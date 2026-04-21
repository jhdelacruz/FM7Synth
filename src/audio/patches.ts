// Named factory patches. Each showcases a classic FM sound. Algorithms chosen to match
// the role: bell-like stacks, bass chains with feedback, brass with slow attack, etc.

import { PATCH_VERSION, type Patch, type OperatorPatch } from './patch';
import type { EnvelopeParams } from './envelope';

function op(
  ratio: number,
  level: number,
  envelope: EnvelopeParams,
  extras: Partial<Pick<OperatorPatch, 'fixed' | 'fixedHz' | 'detune'>> = {},
): OperatorPatch {
  return {
    ratio,
    fixedHz: extras.fixedHz ?? 440,
    fixed: extras.fixed ?? false,
    detune: extras.detune ?? 0,
    level,
    envelope,
  };
}

const ePiano: Patch = {
  version: PATCH_VERSION,
  name: 'E-PIANO',
  algorithm: 5,
  feedback: 20,
  masterLevel: 0.6,
  operators: [
    op(1, 99, { rates: [99, 60, 30, 70], levels: [99, 80, 65, 0] }),
    op(14, 70, { rates: [99, 55, 30, 80], levels: [99, 50, 0, 0] }),
    op(1, 85, { rates: [99, 60, 30, 70], levels: [99, 78, 60, 0] }, { detune: 3 }),
    op(1, 58, { rates: [99, 50, 30, 80], levels: [99, 45, 0, 0] }),
    op(1, 75, { rates: [99, 60, 30, 70], levels: [99, 70, 55, 0] }, { detune: -3 }),
    op(3, 55, { rates: [99, 55, 30, 80], levels: [99, 40, 0, 0] }),
  ],
};

const bell: Patch = {
  version: PATCH_VERSION,
  name: 'BELL',
  algorithm: 5,
  feedback: 35,
  masterLevel: 0.55,
  operators: [
    op(1, 99, { rates: [99, 40, 20, 40], levels: [99, 85, 70, 0] }),
    op(7, 80, { rates: [99, 35, 20, 50], levels: [99, 60, 30, 0] }),
    op(1.41, 85, { rates: [99, 42, 20, 40], levels: [99, 78, 60, 0] }, { detune: 6 }),
    op(11, 70, { rates: [99, 38, 20, 50], levels: [99, 55, 20, 0] }),
    op(3.5, 70, { rates: [99, 45, 20, 40], levels: [99, 65, 45, 0] }, { detune: -4 }),
    op(4.99, 65, { rates: [99, 40, 20, 50], levels: [99, 50, 10, 0] }),
  ],
};

const bass: Patch = {
  version: PATCH_VERSION,
  name: 'FM BASS',
  algorithm: 1,
  feedback: 55,
  masterLevel: 0.65,
  operators: [
    op(1, 99, { rates: [99, 70, 40, 80], levels: [99, 85, 70, 0] }),
    op(1, 75, { rates: [99, 60, 40, 85], levels: [99, 50, 30, 0] }),
    op(1, 85, { rates: [99, 70, 40, 80], levels: [99, 80, 60, 0] }),
    op(2, 70, { rates: [99, 65, 40, 85], levels: [99, 55, 25, 0] }),
    op(3, 65, { rates: [99, 60, 40, 85], levels: [99, 50, 20, 0] }),
    op(1, 80, { rates: [99, 55, 40, 85], levels: [99, 70, 40, 0] }),
  ],
};

const brass: Patch = {
  version: PATCH_VERSION,
  name: 'BRASS',
  algorithm: 8,
  feedback: 25,
  masterLevel: 0.55,
  operators: [
    op(1, 99, { rates: [70, 55, 40, 60], levels: [99, 85, 80, 0] }),
    op(1, 78, { rates: [65, 50, 40, 65], levels: [99, 70, 60, 0] }),
    op(1, 95, { rates: [70, 55, 40, 60], levels: [99, 82, 78, 0] }, { detune: 4 }),
    op(2, 70, { rates: [60, 50, 40, 70], levels: [99, 60, 50, 0] }),
    op(1, 72, { rates: [65, 55, 40, 65], levels: [99, 65, 55, 0] }, { detune: -4 }),
    op(2, 65, { rates: [55, 50, 40, 70], levels: [99, 55, 45, 0] }),
  ],
};

const pad: Patch = {
  version: PATCH_VERSION,
  name: 'SOFT PAD',
  algorithm: 22,
  feedback: 10,
  masterLevel: 0.5,
  operators: [
    op(1, 99, { rates: [45, 30, 25, 35], levels: [99, 85, 75, 0] }),
    op(1, 80, { rates: [55, 35, 25, 40], levels: [99, 70, 55, 0] }, { detune: 5 }),
    op(2, 70, { rates: [50, 35, 25, 40], levels: [99, 65, 45, 0] }),
    op(3, 65, { rates: [50, 35, 25, 40], levels: [99, 60, 40, 0] }, { detune: -5 }),
    op(1, 75, { rates: [45, 30, 25, 35], levels: [99, 75, 60, 0] }),
    op(0.5, 60, { rates: [40, 30, 25, 40], levels: [99, 55, 30, 0] }),
  ],
};

export const PATCHES: Record<string, Patch> = {
  'E-Piano': ePiano,
  Bell: bell,
  Bass: bass,
  Brass: brass,
  Pad: pad,
};

export const PATCH_NAMES = Object.keys(PATCHES);

export function getPatch(name: string): Patch | undefined {
  return PATCHES[name];
}
