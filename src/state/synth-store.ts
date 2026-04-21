// Zustand store for UI-visible synth state. Per-note audio state lives inside the worklet.
// Selectors in components should be narrow (pick the one value they render) to avoid re-render
// storms when a single knob is dragged.

import { create } from 'zustand';
import { defaultPatch, type Patch, type OperatorPatch } from '../audio/patch';
import type { EnvelopeParams } from '../audio/envelope';

interface SynthState {
  patch: Patch;
  started: boolean;
  midiStatus: {
    supported: boolean;
    enabled: boolean;
    inputs: string[];
    activeInput: string | null;
    error?: string;
  };
  keyboardHeld: number[];
  keyboardOctave: number;
  setStarted: (started: boolean) => void;
  setPatch: (patch: Patch) => void;
  setPatchName: (name: string) => void;
  setAlgorithm: (id: number) => void;
  setFeedback: (feedback: number) => void;
  setMasterLevel: (level: number) => void;
  updateOperator: (index: number, patch: Partial<OperatorPatch>) => void;
  updateOperatorEnvelope: (index: number, env: Partial<EnvelopeParams>) => void;
  setMidiStatus: (s: SynthState['midiStatus']) => void;
  setKeyboardState: (octave: number, held: number[]) => void;
}

export const useSynthStore = create<SynthState>((set) => ({
  patch: defaultPatch(),
  started: false,
  midiStatus: {
    supported: false,
    enabled: false,
    inputs: [],
    activeInput: null,
  },
  keyboardHeld: [],
  keyboardOctave: 4,
  setStarted: (started) => set({ started }),
  setPatch: (patch) => set({ patch }),
  setPatchName: (name) => set((s) => ({ patch: { ...s.patch, name } })),
  setAlgorithm: (id) => set((s) => ({ patch: { ...s.patch, algorithm: id } })),
  setFeedback: (feedback) => set((s) => ({ patch: { ...s.patch, feedback } })),
  setMasterLevel: (masterLevel) => set((s) => ({ patch: { ...s.patch, masterLevel } })),
  updateOperator: (index, partial) =>
    set((s) => {
      const next = s.patch.operators.slice() as Patch['operators'];
      next[index] = { ...next[index], ...partial };
      return { patch: { ...s.patch, operators: next } };
    }),
  updateOperatorEnvelope: (index, envPartial) =>
    set((s) => {
      const next = s.patch.operators.slice() as Patch['operators'];
      const cur = next[index];
      next[index] = {
        ...cur,
        envelope: {
          rates: envPartial.rates ?? cur.envelope.rates,
          levels: envPartial.levels ?? cur.envelope.levels,
        },
      };
      return { patch: { ...s.patch, operators: next } };
    }),
  setMidiStatus: (midiStatus) => set({ midiStatus }),
  setKeyboardState: (keyboardOctave, keyboardHeld) => set({ keyboardOctave, keyboardHeld }),
}));
