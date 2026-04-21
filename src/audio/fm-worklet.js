// FM voice processor — runs inside AudioWorkletGlobalScope.
//
// Single processor instance manages a pool of `NUM_VOICES` voices. Main thread controls it via:
//   - port.postMessage({ type: 'noteOn', note, velocity })
//   - port.postMessage({ type: 'noteOff', note })
//   - port.postMessage({ type: 'patch', patch })            // full patch
//   - port.postMessage({ type: 'algorithm', algorithm })    // { carriers, modulations, feedback }
//   - port.postMessage({ type: 'operator', index, op })     // one operator's params
//   - port.postMessage({ type: 'allNotesOff' })
//
// AudioParam descriptors are exposed for two k-rate params that benefit from ramping:
//   - masterLevel (0..1)
//   - feedback    (0..1)  raw feedback amount; the algorithm picks which op has feedback.
//
// CRITICAL: nothing in process() allocates or logs.

const NUM_VOICES = 16;
const NUM_OPS = 6;
const TWO_PI = Math.PI * 2;

function midiToHz(note) {
  return 440 * Math.pow(2, (note - 69) / 12);
}

function rateIncrement(rate, sampleRate) {
  const r = rate < 0 ? 0 : rate > 99 ? 99 : rate;
  const seconds = 0.04 * Math.pow(2, (99 - r) / 8);
  return 1 / (seconds * sampleRate);
}

function normalizeLevel(level) {
  const l = level < 0 ? 0 : level > 99 ? 99 : level;
  return l / 99;
}

// Map operator output level (0..99) to a dB-like gain. The DX7 curve is steep near zero and
// compresses at the top; this is a simple approximation.
function opLevelToGain(level) {
  const l = level < 0 ? 0 : level > 99 ? 99 : level;
  if (l === 0) return 0;
  const normalized = l / 99;
  // ~ -48dB at level 1 to 0dB at level 99
  return Math.pow(normalized, 2.0);
}

// ---------------------------------------------------------------------------
// Voice — allocated once; all state is mutated in place.
// ---------------------------------------------------------------------------
class Voice {
  constructor(sampleRate) {
    this.sampleRate = sampleRate;
    this.note = -1;
    this.velocity = 0;
    this.active = false;
    this.gate = false;
    this.age = 0;

    // Per-operator state.
    this.phase = new Float32Array(NUM_OPS);
    this.freq = new Float32Array(NUM_OPS);
    this.phaseInc = new Float32Array(NUM_OPS); // 2π * freq / sampleRate, pre-computed.
    this.opGain = new Float32Array(NUM_OPS);   // output level * velocity, pre-computed.
    this.opOut = new Float32Array(NUM_OPS);    // this-sample output, read by downstream ops.

    // Feedback one-sample-delay pair (DX7 averages last two outputs).
    this.fbPrev1 = new Float32Array(NUM_OPS);
    this.fbPrev2 = new Float32Array(NUM_OPS);

    // Envelope state per operator.
    this.envStage = new Int8Array(NUM_OPS);  // 0 idle, 1 atk, 2 dec1, 3 dec2, 4 sustain, 5 rel
    this.envValue = new Float32Array(NUM_OPS);
    this.envTarget = new Float32Array(NUM_OPS);
    this.envInc = new Float32Array(NUM_OPS);
  }

  reset() {
    this.active = false;
    this.gate = false;
    this.note = -1;
    for (let i = 0; i < NUM_OPS; i++) {
      this.phase[i] = 0;
      this.opOut[i] = 0;
      this.fbPrev1[i] = 0;
      this.fbPrev2[i] = 0;
      this.envStage[i] = 0;
      this.envValue[i] = 0;
    }
  }
}

// ---------------------------------------------------------------------------
// Processor
// ---------------------------------------------------------------------------
class FMVoiceProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: 'masterLevel',
        defaultValue: 0.6,
        minValue: 0,
        maxValue: 1,
        automationRate: 'k-rate',
      },
      {
        name: 'feedback',
        defaultValue: 0,
        minValue: 0,
        maxValue: 1,
        automationRate: 'k-rate',
      },
    ];
  }

  constructor() {
    super();

    this.voices = new Array(NUM_VOICES);
    for (let i = 0; i < NUM_VOICES; i++) {
      this.voices[i] = new Voice(sampleRate);
    }

    // Per-operator patch state (shared across all voices).
    this.opRatio = new Float32Array(NUM_OPS);
    this.opFixedHz = new Float32Array(NUM_OPS);
    this.opFixed = new Uint8Array(NUM_OPS);
    this.opDetune = new Float32Array(NUM_OPS);
    this.opLevel = new Float32Array(NUM_OPS);
    this.opRates = [
      new Float32Array(NUM_OPS),
      new Float32Array(NUM_OPS),
      new Float32Array(NUM_OPS),
      new Float32Array(NUM_OPS),
    ];
    this.opLevels = [
      new Float32Array(NUM_OPS),
      new Float32Array(NUM_OPS),
      new Float32Array(NUM_OPS),
      new Float32Array(NUM_OPS),
    ];

    // Algorithm routing — flat preallocated structures.
    // carriers: 6 slots, value 1 if that op is a carrier.
    this.isCarrier = new Uint8Array(NUM_OPS);
    // modMatrix[carrier*NUM_OPS + k] = index of k-th modulator feeding `carrier`, or -1.
    this.modMatrix = new Int8Array(NUM_OPS * NUM_OPS);
    this.modCount = new Int8Array(NUM_OPS);
    this.fbOp = -1;

    // Default: algorithm 32 (all carriers, no mod).
    this.setAlgorithmData({ carriers: [0, 1, 2, 3, 4, 5], modulations: [], feedback: 5 });

    // Default operator params.
    for (let i = 0; i < NUM_OPS; i++) {
      this.opRatio[i] = 1;
      this.opFixedHz[i] = 440;
      this.opFixed[i] = 0;
      this.opDetune[i] = 0;
      this.opLevel[i] = 80;
      this.opRates[0][i] = 99;
      this.opRates[1][i] = 60;
      this.opRates[2][i] = 40;
      this.opRates[3][i] = 60;
      this.opLevels[0][i] = 99;
      this.opLevels[1][i] = 80;
      this.opLevels[2][i] = 70;
      this.opLevels[3][i] = 0;
    }

    this.port.onmessage = (e) => this.onMessage(e.data);
  }

  onMessage(msg) {
    if (!msg || !msg.type) return;
    switch (msg.type) {
      case 'noteOn':
        this.noteOn(msg.note, msg.velocity);
        break;
      case 'noteOff':
        this.noteOff(msg.note);
        break;
      case 'allNotesOff':
        for (let i = 0; i < NUM_VOICES; i++) this.voices[i].reset();
        break;
      case 'patch':
        this.applyPatch(msg.patch);
        break;
      case 'algorithm':
        this.setAlgorithmData(msg.algorithm);
        break;
      case 'operator':
        this.applyOperator(msg.index, msg.op);
        break;
      default:
        break;
    }
  }

  setAlgorithmData(alg) {
    for (let i = 0; i < NUM_OPS; i++) {
      this.isCarrier[i] = 0;
      this.modCount[i] = 0;
      for (let k = 0; k < NUM_OPS; k++) {
        this.modMatrix[i * NUM_OPS + k] = -1;
      }
    }
    const carriers = alg.carriers || [];
    for (let i = 0; i < carriers.length; i++) {
      const c = carriers[i];
      if (c >= 0 && c < NUM_OPS) this.isCarrier[c] = 1;
    }
    const mods = alg.modulations || [];
    for (let i = 0; i < mods.length; i++) {
      const m = mods[i][0];
      const c = mods[i][1];
      if (m < 0 || m >= NUM_OPS || c < 0 || c >= NUM_OPS) continue;
      const slot = this.modCount[c];
      if (slot < NUM_OPS) {
        this.modMatrix[c * NUM_OPS + slot] = m;
        this.modCount[c] = slot + 1;
      }
    }
    this.fbOp = typeof alg.feedback === 'number' ? alg.feedback : -1;
  }

  applyPatch(patch) {
    if (!patch || !Array.isArray(patch.operators)) return;
    for (let i = 0; i < NUM_OPS; i++) {
      this.applyOperator(i, patch.operators[i]);
    }
  }

  applyOperator(index, op) {
    if (index < 0 || index >= NUM_OPS || !op) return;
    this.opRatio[index] = op.ratio;
    this.opFixedHz[index] = op.fixedHz;
    this.opFixed[index] = op.fixed ? 1 : 0;
    this.opDetune[index] = op.detune;
    this.opLevel[index] = op.level;
    if (op.envelope) {
      this.opRates[0][index] = op.envelope.rates[0];
      this.opRates[1][index] = op.envelope.rates[1];
      this.opRates[2][index] = op.envelope.rates[2];
      this.opRates[3][index] = op.envelope.rates[3];
      this.opLevels[0][index] = op.envelope.levels[0];
      this.opLevels[1][index] = op.envelope.levels[1];
      this.opLevels[2][index] = op.envelope.levels[2];
      this.opLevels[3][index] = op.envelope.levels[3];
    }
  }

  noteOn(note, velocity) {
    const voiceIdx = this.allocateVoice(note);
    const v = this.voices[voiceIdx];
    v.note = note;
    v.velocity = velocity / 127;
    v.active = true;
    v.gate = true;
    v.age = 0;

    const baseHz = midiToHz(note);
    for (let i = 0; i < NUM_OPS; i++) {
      const detuneMul = Math.pow(2, this.opDetune[i] / 1200);
      const hz = (this.opFixed[i] ? this.opFixedHz[i] : baseHz * this.opRatio[i]) * detuneMul;
      v.freq[i] = hz;
      v.phaseInc[i] = (TWO_PI * hz) / sampleRate;
      v.phase[i] = 0;
      v.fbPrev1[i] = 0;
      v.fbPrev2[i] = 0;
      v.opGain[i] = opLevelToGain(this.opLevel[i]) * v.velocity;

      // Start envelope at attack stage.
      v.envStage[i] = 1;
      v.envValue[i] = 0;
      v.envTarget[i] = normalizeLevel(this.opLevels[0][i]);
      v.envInc[i] = rateIncrement(this.opRates[0][i], sampleRate);
    }
  }

  noteOff(note) {
    for (let i = 0; i < NUM_VOICES; i++) {
      const v = this.voices[i];
      if (v.active && v.gate && v.note === note) {
        v.gate = false;
        for (let op = 0; op < NUM_OPS; op++) {
          v.envStage[op] = 5; // release
          v.envTarget[op] = normalizeLevel(this.opLevels[3][op]);
          v.envInc[op] = rateIncrement(this.opRates[3][op], sampleRate);
        }
      }
    }
  }

  allocateVoice(note) {
    // Reuse a voice already playing the same note (retrigger).
    for (let i = 0; i < NUM_VOICES; i++) {
      if (this.voices[i].active && this.voices[i].note === note) return i;
    }
    // Find idle voice.
    for (let i = 0; i < NUM_VOICES; i++) {
      if (!this.voices[i].active) return i;
    }
    // Steal oldest released voice first, else oldest overall.
    let stealIdx = 0;
    let stealAge = -1;
    let releasedIdx = -1;
    let releasedAge = -1;
    for (let i = 0; i < NUM_VOICES; i++) {
      const v = this.voices[i];
      if (!v.gate && v.age > releasedAge) {
        releasedAge = v.age;
        releasedIdx = i;
      }
      if (v.age > stealAge) {
        stealAge = v.age;
        stealIdx = i;
      }
    }
    return releasedIdx >= 0 ? releasedIdx : stealIdx;
  }

  sine(x) {
    // Wrap phase; Math.sin handles any value but keeping phase bounded avoids precision loss.
    return Math.sin(x);
  }

  process(_inputs, outputs, parameters) {
    const output = outputs[0];
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : output[0];
    const numFrames = outL.length;

    const masterLevelArr = parameters.masterLevel;
    const feedbackArr = parameters.feedback;
    const masterLevel = masterLevelArr.length > 0 ? masterLevelArr[0] : 0.6;
    const feedbackAmt = feedbackArr.length > 0 ? feedbackArr[0] : 0;

    // Zero output buffer first.
    for (let i = 0; i < numFrames; i++) {
      outL[i] = 0;
      if (outR !== outL) outR[i] = 0;
    }

    const fbOp = this.fbOp;
    // DX7 feedback ranges roughly 0..2π mod depth, scaled nonlinearly. Keep simple.
    const fbScale = feedbackAmt * TWO_PI;

    for (let vi = 0; vi < NUM_VOICES; vi++) {
      const voice = this.voices[vi];
      if (!voice.active) continue;

      for (let i = 0; i < numFrames; i++) {
        // Tick envelopes and compute per-operator output.
        // Iterate operators in top-down order (OP6 -> OP1 == index 5 -> 0) so modulators
        // produced earlier in the block are available as carriers see them.
        for (let o = NUM_OPS - 1; o >= 0; o--) {
          // Envelope tick (inlined for speed).
          const stage = voice.envStage[o];
          let envVal = voice.envValue[o];
          if (stage !== 0 && stage !== 4) {
            const tgt = voice.envTarget[o];
            const inc = voice.envInc[o];
            if (envVal < tgt) {
              envVal += inc;
              if (envVal >= tgt) {
                envVal = tgt;
                // Advance stage.
                if (stage === 1) {
                  voice.envStage[o] = 2;
                  voice.envTarget[o] = normalizeLevel(this.opLevels[1][o]);
                  voice.envInc[o] = rateIncrement(this.opRates[1][o], sampleRate);
                } else if (stage === 2) {
                  voice.envStage[o] = 3;
                  voice.envTarget[o] = normalizeLevel(this.opLevels[2][o]);
                  voice.envInc[o] = rateIncrement(this.opRates[2][o], sampleRate);
                } else if (stage === 3) {
                  voice.envStage[o] = 4; // sustain
                } else if (stage === 5) {
                  voice.envStage[o] = 0;
                  envVal = 0;
                }
              }
            } else if (envVal > tgt) {
              envVal -= inc;
              if (envVal <= tgt) {
                envVal = tgt;
                if (stage === 1) {
                  voice.envStage[o] = 2;
                  voice.envTarget[o] = normalizeLevel(this.opLevels[1][o]);
                  voice.envInc[o] = rateIncrement(this.opRates[1][o], sampleRate);
                } else if (stage === 2) {
                  voice.envStage[o] = 3;
                  voice.envTarget[o] = normalizeLevel(this.opLevels[2][o]);
                  voice.envInc[o] = rateIncrement(this.opRates[2][o], sampleRate);
                } else if (stage === 3) {
                  voice.envStage[o] = 4;
                } else if (stage === 5) {
                  voice.envStage[o] = 0;
                  envVal = 0;
                }
              }
            }
          }
          voice.envValue[o] = envVal;

          // Sum modulators for this operator.
          let mod = 0;
          const modStart = o * NUM_OPS;
          const mc = this.modCount[o];
          for (let k = 0; k < mc; k++) {
            const mIdx = this.modMatrix[modStart + k];
            if (mIdx >= 0) mod += voice.opOut[mIdx];
          }

          // Feedback (DX7-style: average of last two outputs, scaled).
          if (o === fbOp) {
            const fb = (voice.fbPrev1[o] + voice.fbPrev2[o]) * 0.5 * fbScale;
            mod += fb;
          }

          // Phase modulation: mod treated as radians added to phase.
          const sample = this.sine(voice.phase[o] + mod) * envVal * voice.opGain[o];
          voice.opOut[o] = sample;

          // Update feedback history for this operator.
          voice.fbPrev2[o] = voice.fbPrev1[o];
          voice.fbPrev1[o] = sample;

          // Advance phase; wrap to keep precision.
          let ph = voice.phase[o] + voice.phaseInc[o];
          if (ph >= TWO_PI) ph -= TWO_PI;
          voice.phase[o] = ph;
        }

        // Sum carriers to voice output.
        let voiceOut = 0;
        for (let o = 0; o < NUM_OPS; o++) {
          if (this.isCarrier[o]) voiceOut += voice.opOut[o];
        }

        outL[i] += voiceOut;
        if (outR !== outL) outR[i] += voiceOut;
      }

      // Deactivate voice if all envelopes are idle.
      let anyActive = false;
      for (let o = 0; o < NUM_OPS; o++) {
        if (voice.envStage[o] !== 0) {
          anyActive = true;
          break;
        }
      }
      if (!anyActive) {
        voice.active = false;
        voice.note = -1;
      }
      voice.age += numFrames;
    }

    // Apply master level and a gentle clipping safety net to prevent runaway feedback blowouts.
    for (let i = 0; i < numFrames; i++) {
      let s = outL[i] * masterLevel;
      // Soft clip via tanh — cheap enough at 44.1kHz.
      if (s > 1.2) s = 1.2;
      else if (s < -1.2) s = -1.2;
      outL[i] = s;
      if (outR !== outL) {
        let sr = outR[i] * masterLevel;
        if (sr > 1.2) sr = 1.2;
        else if (sr < -1.2) sr = -1.2;
        outR[i] = sr;
      }
    }

    return true;
  }
}

registerProcessor('fm-voice-processor', FMVoiceProcessor);
