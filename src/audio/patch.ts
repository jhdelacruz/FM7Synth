// Patch format. Versioned — bump PATCH_VERSION and add a migration when fields change.

import type { EnvelopeParams } from './envelope';

export const PATCH_VERSION = 1;

export interface OperatorPatch {
  // Frequency: either a ratio multiplier of the note frequency, or a fixed Hz.
  ratio: number; // used when fixed === false
  fixedHz: number; // used when fixed === true
  fixed: boolean;
  detune: number; // cents, -50..50
  level: number; // 0..99, output level of this operator
  envelope: EnvelopeParams;
}

export interface Patch {
  version: number;
  name: string;
  algorithm: number; // 1..32
  feedback: number; // 0..99, applied to the feedback operator defined by the algorithm
  operators: [OperatorPatch, OperatorPatch, OperatorPatch, OperatorPatch, OperatorPatch, OperatorPatch];
  masterLevel: number; // 0..1
}

export function defaultOperator(level: number, ratio: number): OperatorPatch {
  return {
    ratio,
    fixedHz: 440,
    fixed: false,
    detune: 0,
    level,
    envelope: {
      rates: [99, 60, 40, 60],
      levels: [99, 80, 70, 0],
    },
  };
}

export function defaultPatch(): Patch {
  // An e-piano-ish init patch using algorithm 5 (three 2-op stacks).
  return {
    version: PATCH_VERSION,
    name: 'INIT',
    algorithm: 5,
    feedback: 0,
    operators: [
      { ...defaultOperator(99, 1), envelope: { rates: [99, 50, 30, 70], levels: [99, 75, 60, 0] } },
      { ...defaultOperator(70, 14), envelope: { rates: [99, 40, 30, 70], levels: [99, 60, 0, 0] } },
      { ...defaultOperator(99, 1), envelope: { rates: [99, 50, 30, 70], levels: [99, 70, 55, 0] } },
      { ...defaultOperator(65, 1), envelope: { rates: [99, 40, 30, 70], levels: [99, 55, 0, 0] } },
      { ...defaultOperator(99, 1), envelope: { rates: [99, 50, 30, 70], levels: [99, 65, 50, 0] } },
      { ...defaultOperator(60, 3), envelope: { rates: [99, 40, 30, 70], levels: [99, 50, 0, 0] } },
    ],
    masterLevel: 0.6,
  };
}

// Migration stub — add cases as PATCH_VERSION increments.
export function migratePatch(input: unknown): Patch {
  const p = input as Partial<Patch> & { version?: number };
  if (!p || typeof p !== 'object' || !p.version) {
    return defaultPatch();
  }
  if (p.version === PATCH_VERSION) {
    return p as Patch;
  }
  // Future migrations land here.
  return defaultPatch();
}

// MIDI note number -> Hz (A4 = 69 = 440Hz).
export function midiToHz(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}
