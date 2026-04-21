// Web MIDI bridge. Wraps webmidi.js and forwards note events to the synth engine.
// Falls back gracefully on Safari/Firefox where WebMIDI is partial or absent.

import { WebMidi, type Input, type NoteMessageEvent } from 'webmidi';
import type { SynthEngine } from '../audio/synth-engine';

export interface MidiStatus {
  supported: boolean;
  enabled: boolean;
  inputs: string[];
  activeInput: string | null;
  error?: string;
}

type Listener = (status: MidiStatus) => void;

export class MidiInput {
  private engine: SynthEngine;
  private current: Input | null = null;
  private listeners = new Set<Listener>();
  private status: MidiStatus = {
    supported: typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator,
    enabled: false,
    inputs: [],
    activeInput: null,
  };

  constructor(engine: SynthEngine) {
    this.engine = engine;
  }

  getStatus(): MidiStatus {
    return this.status;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.status);
    return () => this.listeners.delete(fn);
  }

  async enable(sysex = false): Promise<void> {
    if (!this.status.supported) {
      this.update({ error: 'Web MIDI not supported in this browser' });
      return;
    }
    try {
      await WebMidi.enable({ sysex });
      const inputs = WebMidi.inputs.map((i) => i.name);
      const first = WebMidi.inputs[0] ?? null;
      this.update({ enabled: true, inputs, error: undefined });
      if (first) this.selectInput(first.name);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.update({ enabled: false, error: msg });
    }
  }

  selectInput(name: string): void {
    if (this.current) {
      this.current.removeListener();
    }
    const input = WebMidi.getInputByName(name);
    if (!input) {
      this.update({ activeInput: null, error: `Input "${name}" not found` });
      return;
    }
    input.addListener('noteon', this.onNoteOn);
    input.addListener('noteoff', this.onNoteOff);
    this.current = input;
    this.update({ activeInput: input.name, error: undefined });
  }

  disable(): void {
    if (this.current) {
      this.current.removeListener();
      this.current = null;
    }
    this.update({ enabled: false, activeInput: null });
  }

  private onNoteOn = (e: NoteMessageEvent): void => {
    const velocity = Math.round(e.note.attack * 127);
    this.engine.noteOn(e.note.number, velocity);
  };

  private onNoteOff = (e: NoteMessageEvent): void => {
    this.engine.noteOff(e.note.number);
  };

  private update(patch: Partial<MidiStatus>): void {
    this.status = { ...this.status, ...patch };
    this.listeners.forEach((fn) => fn(this.status));
  }
}
