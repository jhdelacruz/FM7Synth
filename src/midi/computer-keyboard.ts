// QWERTY computer-keyboard → MIDI note mapping. Piano-style two-row layout starting at C4.
//
// White keys: a s d f g h j k l ;  -> C4 D4 E4 F4 G4 A4 B4 C5 D5 E5
// Black keys: w e   t y u   o p    -> C#4 D#4  F#4 G#4 A#4  C#5 D#5
//
// Z/X shift octave down/up.
//
// Ignores OS key-repeat; tracks held keys in a Set so keyup always releases.

import type { SynthEngine } from '../audio/synth-engine';

const LAYOUT: Record<string, number> = {
  a: 0,
  w: 1,
  s: 2,
  e: 3,
  d: 4,
  f: 5,
  t: 6,
  g: 7,
  y: 8,
  h: 9,
  u: 10,
  j: 11,
  k: 12,
  o: 13,
  l: 14,
  p: 15,
  ';': 16,
};

export class ComputerKeyboard {
  private engine: SynthEngine;
  private held = new Set<number>();
  private octave = 4;
  private attached = false;
  private listener: ((state: { octave: number; held: number[] }) => void) | null = null;

  constructor(engine: SynthEngine) {
    this.engine = engine;
  }

  attach(): void {
    if (this.attached) return;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.attached = true;
  }

  detach(): void {
    if (!this.attached) return;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.attached = false;
    this.releaseAll();
  }

  onChange(cb: (state: { octave: number; held: number[] }) => void): () => void {
    this.listener = cb;
    this.emit();
    return () => {
      this.listener = null;
    };
  }

  getOctave(): number {
    return this.octave;
  }

  shiftOctave(delta: number): void {
    const next = Math.max(0, Math.min(8, this.octave + delta));
    if (next === this.octave) return;
    this.releaseAll();
    this.octave = next;
    this.emit();
  }

  private keyToNote(key: string): number | null {
    const idx = LAYOUT[key];
    if (idx === undefined) return null;
    return this.octave * 12 + 12 + idx;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
      return;
    }
    const key = e.key.toLowerCase();
    if (key === 'z') {
      this.shiftOctave(-1);
      return;
    }
    if (key === 'x') {
      this.shiftOctave(1);
      return;
    }
    const note = this.keyToNote(key);
    if (note === null) return;
    if (this.held.has(note)) return;
    this.held.add(note);
    this.engine.noteOn(note, 100);
    this.emit();
    e.preventDefault();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    const key = e.key.toLowerCase();
    const note = this.keyToNote(key);
    if (note === null) return;
    if (this.held.delete(note)) {
      this.engine.noteOff(note);
      this.emit();
    }
  };

  private onBlur = (): void => {
    this.releaseAll();
  };

  private releaseAll(): void {
    for (const note of this.held) this.engine.noteOff(note);
    this.held.clear();
    this.emit();
  }

  private emit(): void {
    this.listener?.({ octave: this.octave, held: [...this.held] });
  }
}
