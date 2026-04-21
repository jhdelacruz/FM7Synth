// DX7-style 4-rate / 4-level envelope.
//
// Each operator has its own envelope with eight parameters:
//   rates[0..3]  — 0..99, controls the time taken to go from the previous level to levels[i].
//                  Larger rate = faster. Non-linear curve (see rateIncrement below).
//   levels[0..3] — 0..99, the target level at the end of each stage, normalized to 0..1.
//
// Stage transitions:
//   key-on  : stage 0 -> 1 -> 2 -> sustain at level[2]
//   key-off : jump to stage 3, target level[3] (usually 0)
//
// Rate curve: approximated from the DX7 service manual. The real DX7 uses a lookup table per
// operator that scales with key/rate scaling; we use a closed-form approximation that's close
// enough for musical use. Time to cross the full 0..1 range for rate r:
//     time_seconds ≈ 0.04 * 2^((99 - r) / 8)
// So rate 99 ≈ 40ms fastest, rate 50 ≈ 2s, rate 0 ≈ 40s.

export interface EnvelopeParams {
  rates: [number, number, number, number];
  levels: [number, number, number, number];
}

export const DEFAULT_ENVELOPE: EnvelopeParams = {
  rates: [99, 60, 40, 60],
  levels: [99, 80, 70, 0],
};

export function normalizeLevel(level: number): number {
  // DX7 levels are 0..99 on a perceptually near-logarithmic scale. For the simplified
  // envelope output we normalize linearly; operator output level applies the dB-like curve.
  return Math.max(0, Math.min(99, level)) / 99;
}

// Seconds required to traverse the full 0..1 range at the given rate (0..99).
export function rateToSeconds(rate: number): number {
  const r = Math.max(0, Math.min(99, rate));
  return 0.04 * Math.pow(2, (99 - r) / 8);
}

// Per-sample increment to cross the full 0..1 range, given a rate and sample rate.
export function rateIncrement(rate: number, sampleRate: number): number {
  const seconds = rateToSeconds(rate);
  return 1 / (seconds * sampleRate);
}

export const EnvStage = {
  Idle: 0,
  Attack: 1, // -> levels[0]
  Decay1: 2, // -> levels[1]
  Decay2: 3, // -> levels[2] (sustain when reached)
  Sustain: 4, // holding at levels[2]
  Release: 5, // -> levels[3]
} as const;
export type EnvStageValue = (typeof EnvStage)[keyof typeof EnvStage];

// Pure-JS envelope for tests and reference. The worklet has a hand-inlined version for speed.
export class Envelope {
  private params: EnvelopeParams;
  private sampleRate: number;
  private stage: EnvStageValue = EnvStage.Idle;
  private value = 0;
  private target = 0;
  private inc = 0;

  constructor(params: EnvelopeParams, sampleRate: number) {
    this.params = params;
    this.sampleRate = sampleRate;
  }

  setParams(params: EnvelopeParams): void {
    this.params = params;
  }

  noteOn(): void {
    this.stage = EnvStage.Attack;
    this.target = normalizeLevel(this.params.levels[0]);
    this.inc = rateIncrement(this.params.rates[0], this.sampleRate);
  }

  noteOff(): void {
    if (this.stage === EnvStage.Idle) return;
    this.stage = EnvStage.Release;
    this.target = normalizeLevel(this.params.levels[3]);
    this.inc = rateIncrement(this.params.rates[3], this.sampleRate);
  }

  reset(): void {
    this.stage = EnvStage.Idle;
    this.value = 0;
  }

  getStage(): EnvStageValue {
    return this.stage;
  }

  isActive(): boolean {
    return this.stage !== EnvStage.Idle;
  }

  // Advance one sample and return the current envelope output (0..1).
  tick(): number {
    if (this.stage === EnvStage.Idle) return 0;
    if (this.stage === EnvStage.Sustain) return this.value;

    if (this.value < this.target) {
      this.value += this.inc;
      if (this.value >= this.target) {
        this.value = this.target;
        this.advance();
      }
    } else if (this.value > this.target) {
      this.value -= this.inc;
      if (this.value <= this.target) {
        this.value = this.target;
        this.advance();
      }
    } else {
      this.advance();
    }
    return this.value;
  }

  private advance(): void {
    switch (this.stage) {
      case EnvStage.Attack:
        this.stage = EnvStage.Decay1;
        this.target = normalizeLevel(this.params.levels[1]);
        this.inc = rateIncrement(this.params.rates[1], this.sampleRate);
        break;
      case EnvStage.Decay1:
        this.stage = EnvStage.Decay2;
        this.target = normalizeLevel(this.params.levels[2]);
        this.inc = rateIncrement(this.params.rates[2], this.sampleRate);
        break;
      case EnvStage.Decay2:
        this.stage = EnvStage.Sustain;
        break;
      case EnvStage.Release:
        this.stage = EnvStage.Idle;
        this.value = 0;
        break;
      default:
        break;
    }
  }
}
