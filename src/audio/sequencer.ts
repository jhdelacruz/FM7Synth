// Dead-simple main-thread sequencer. Schedules note-on / note-off via setTimeout against the
// song's BPM. Not sample-accurate (±few ms under load) — fine for a demo player.
//
// Playback is main-thread because note events are postMessage'd into the worklet; we don't
// gain accuracy by precomputing sample offsets. For tight rhythmic needs, move to an
// AudioContext-clock lookahead scheduler.

import type { SynthEngine } from './synth-engine';

export interface NoteEvent {
  time: number;     // beat start, relative to song start
  note: number;     // MIDI note
  duration: number; // length in beats
  velocity?: number;
}

export interface Song {
  name: string;
  patch: string;    // key in PATCHES
  bpm: number;
  notes: NoteEvent[];
}

type State = 'idle' | 'playing';

export class Sequencer {
  private engine: SynthEngine;
  private timers: number[] = [];
  private playingNotes = new Set<number>();
  private state: State = 'idle';
  private onFinish: (() => void) | null = null;

  constructor(engine: SynthEngine) {
    this.engine = engine;
  }

  get isPlaying(): boolean {
    return this.state === 'playing';
  }

  play(song: Song, onFinish?: () => void): void {
    this.stop();
    if (song.notes.length === 0) {
      onFinish?.();
      return;
    }
    this.state = 'playing';
    this.onFinish = onFinish ?? null;

    const msPerBeat = 60000 / song.bpm;
    let lastEndMs = 0;

    for (const ev of song.notes) {
      const startMs = ev.time * msPerBeat;
      const stopMs = (ev.time + ev.duration) * msPerBeat;
      lastEndMs = Math.max(lastEndMs, stopMs);

      const onTimer = window.setTimeout(() => {
        this.engine.noteOn(ev.note, ev.velocity ?? 100);
        this.playingNotes.add(ev.note);
      }, startMs);
      this.timers.push(onTimer);

      const offTimer = window.setTimeout(() => {
        this.engine.noteOff(ev.note);
        this.playingNotes.delete(ev.note);
      }, stopMs);
      this.timers.push(offTimer);
    }

    // Small tail so the last note's release can ring out before state flips.
    const endTimer = window.setTimeout(() => {
      this.state = 'idle';
      this.timers = [];
      const cb = this.onFinish;
      this.onFinish = null;
      cb?.();
    }, lastEndMs + 100);
    this.timers.push(endTimer);
  }

  stop(): void {
    for (const t of this.timers) window.clearTimeout(t);
    this.timers = [];
    for (const n of this.playingNotes) this.engine.noteOff(n);
    this.playingNotes.clear();
    // Belt-and-suspenders: flush any stray voices.
    this.engine.allNotesOff();
    const wasPlaying = this.state === 'playing';
    this.state = 'idle';
    const cb = this.onFinish;
    this.onFinish = null;
    if (wasPlaying) cb?.();
  }
}
