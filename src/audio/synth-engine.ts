// Main-thread wrapper for the FM worklet. Owns AudioContext lifecycle, the worklet node,
// and the port; exposes a small imperative API consumed by UI + MIDI layers.

import { getAlgorithm } from './algorithms';
import type { Patch, OperatorPatch } from './patch';

export interface EngineOptions {
  sampleRate?: number;
}

export class SynthEngine {
  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private masterParam: AudioParam | null = null;
  private feedbackParam: AudioParam | null = null;
  private ready = false;
  private readonly sampleRateHint: number;

  constructor(opts: EngineOptions = {}) {
    this.sampleRateHint = opts.sampleRate ?? 44100;
  }

  // Must be invoked from a user gesture (click/keydown). Idempotent.
  async start(): Promise<void> {
    if (this.ready) {
      if (this.ctx && this.ctx.state === 'suspended') await this.ctx.resume();
      return;
    }

    const ctx = new AudioContext({
      latencyHint: 'interactive',
      sampleRate: this.sampleRateHint,
    });
    this.ctx = ctx;

    const workletUrl = new URL('./fm-worklet.js', import.meta.url);
    await ctx.audioWorklet.addModule(workletUrl);

    const node = new AudioWorkletNode(ctx, 'fm-voice-processor', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
    this.node = node;
    this.masterParam = node.parameters.get('masterLevel') ?? null;
    this.feedbackParam = node.parameters.get('feedback') ?? null;
    node.connect(ctx.destination);

    if (ctx.state === 'suspended') await ctx.resume();
    this.ready = true;
  }

  get isReady(): boolean {
    return this.ready;
  }

  get currentContextState(): AudioContextState | 'uninitialized' {
    return this.ctx?.state ?? 'uninitialized';
  }

  noteOn(note: number, velocity = 100): void {
    this.node?.port.postMessage({ type: 'noteOn', note, velocity });
  }

  noteOff(note: number): void {
    this.node?.port.postMessage({ type: 'noteOff', note });
  }

  allNotesOff(): void {
    this.node?.port.postMessage({ type: 'allNotesOff' });
  }

  setAlgorithm(id: number): void {
    const alg = getAlgorithm(id);
    this.node?.port.postMessage({
      type: 'algorithm',
      algorithm: {
        carriers: alg.carriers,
        modulations: alg.modulations.map((m) => [m[0], m[1]]),
        feedback: alg.feedback,
      },
    });
  }

  setOperator(index: number, op: OperatorPatch): void {
    this.node?.port.postMessage({ type: 'operator', index, op });
  }

  applyPatch(patch: Patch): void {
    this.setAlgorithm(patch.algorithm);
    this.node?.port.postMessage({ type: 'patch', patch });
    this.setMasterLevel(patch.masterLevel);
    this.setFeedback(patch.feedback);
  }

  setMasterLevel(value: number): void {
    if (!this.ctx || !this.masterParam) return;
    const v = Math.max(0, Math.min(1, value));
    this.masterParam.setTargetAtTime(v, this.ctx.currentTime, 0.01);
  }

  // DX7 feedback param 0..99 — we normalize here so UI can hand us the raw value.
  setFeedback(value: number): void {
    if (!this.ctx || !this.feedbackParam) return;
    const normalized = Math.max(0, Math.min(1, value / 99));
    this.feedbackParam.setTargetAtTime(normalized, this.ctx.currentTime, 0.01);
  }
}
