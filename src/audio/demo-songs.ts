// Demo songs. All melodies below are public domain (traditional / pre-1900).
// Format: array of [noteName, durationBeats] tuples. Times accumulate from 0.
// A leading "_" means rest (no note, just advance time).

import type { NoteEvent, Song } from './sequencer';

const PITCH_CLASS: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

function nameToMidi(name: string): number {
  const m = /^([A-G][#b]?)(-?\d+)$/.exec(name);
  if (!m) throw new Error(`Bad note name: ${name}`);
  const pc = PITCH_CLASS[m[1]];
  if (pc === undefined) throw new Error(`Unknown pitch class: ${m[1]}`);
  const oct = parseInt(m[2], 10);
  return (oct + 1) * 12 + pc;
}

type Step = readonly [string, number] | readonly [string, number, number]; // [name, dur, velocity?]

function seq(steps: Step[], velocity = 100): NoteEvent[] {
  const events: NoteEvent[] = [];
  let t = 0;
  for (const step of steps) {
    const [name, dur, vel] = step;
    if (name !== '_') {
      events.push({
        time: t,
        note: nameToMidi(name),
        // Use 90% of the slot so notes breathe a bit.
        duration: Math.max(0.05, dur * 0.9),
        velocity: vel ?? velocity,
      });
    }
    t += dur;
  }
  return events;
}

// Merge multiple tracks (e.g., melody + bass) into one event list.
function merge(...tracks: NoteEvent[][]): NoteEvent[] {
  return tracks.flat().sort((a, b) => a.time - b.time);
}

// -------- Song 1: Twinkle Twinkle Little Star (traditional) --------
const twinkleSteps: Step[] = [
  ['C4', 1], ['C4', 1], ['G4', 1], ['G4', 1], ['A4', 1], ['A4', 1], ['G4', 2],
  ['F4', 1], ['F4', 1], ['E4', 1], ['E4', 1], ['D4', 1], ['D4', 1], ['C4', 2],
  ['G4', 1], ['G4', 1], ['F4', 1], ['F4', 1], ['E4', 1], ['E4', 1], ['D4', 2],
  ['G4', 1], ['G4', 1], ['F4', 1], ['F4', 1], ['E4', 1], ['E4', 1], ['D4', 2],
  ['C4', 1], ['C4', 1], ['G4', 1], ['G4', 1], ['A4', 1], ['A4', 1], ['G4', 2],
  ['F4', 1], ['F4', 1], ['E4', 1], ['E4', 1], ['D4', 1], ['D4', 1], ['C4', 4],
];

// Simple bass line on downbeats.
const twinkleBassSteps: Step[] = [
  ['C3', 2, 70], ['C3', 2, 70], ['F3', 2, 70], ['C3', 2, 70],
  ['F3', 2, 70], ['C3', 2, 70], ['G3', 2, 70], ['C3', 2, 70],
  ['C3', 2, 70], ['G3', 2, 70], ['C3', 2, 70], ['G3', 2, 70],
  ['C3', 2, 70], ['C3', 2, 70], ['F3', 2, 70], ['C3', 2, 70],
  ['F3', 2, 70], ['C3', 2, 70], ['G3', 2, 70], ['C3', 4, 70],
];

export const twinkle: Song = {
  name: 'Twinkle Twinkle',
  patch: 'Bell',
  bpm: 120,
  notes: merge(seq(twinkleSteps), seq(twinkleBassSteps, 70)),
};

// -------- Song 2: Ode to Joy (Beethoven, 1824) — main theme --------
const odeMelody: Step[] = [
  ['E4', 1], ['E4', 1], ['F4', 1], ['G4', 1],
  ['G4', 1], ['F4', 1], ['E4', 1], ['D4', 1],
  ['C4', 1], ['C4', 1], ['D4', 1], ['E4', 1],
  ['E4', 1.5], ['D4', 0.5], ['D4', 2],

  ['E4', 1], ['E4', 1], ['F4', 1], ['G4', 1],
  ['G4', 1], ['F4', 1], ['E4', 1], ['D4', 1],
  ['C4', 1], ['C4', 1], ['D4', 1], ['E4', 1],
  ['D4', 1.5], ['C4', 0.5], ['C4', 2],

  ['D4', 1], ['D4', 1], ['E4', 1], ['C4', 1],
  ['D4', 1], ['E4', 0.5], ['F4', 0.5], ['E4', 1], ['C4', 1],
  ['D4', 1], ['E4', 0.5], ['F4', 0.5], ['E4', 1], ['D4', 1],
  ['C4', 1], ['D4', 1], ['G3', 2],

  ['E4', 1], ['E4', 1], ['F4', 1], ['G4', 1],
  ['G4', 1], ['F4', 1], ['E4', 1], ['D4', 1],
  ['C4', 1], ['C4', 1], ['D4', 1], ['E4', 1],
  ['D4', 1.5], ['C4', 0.5], ['C4', 2],
];

const odeBass: Step[] = [
  ['C3', 4, 75], ['G2', 4, 75], ['C3', 2, 75], ['G2', 2, 75], ['C3', 4, 75],
  ['C3', 4, 75], ['G2', 4, 75], ['C3', 2, 75], ['G2', 2, 75], ['C3', 4, 75],
  ['G2', 4, 75], ['C3', 4, 75], ['G2', 4, 75], ['C3', 2, 75], ['G2', 2, 75],
  ['C3', 4, 75], ['G2', 4, 75], ['C3', 2, 75], ['G2', 2, 75], ['C3', 4, 75],
];

export const odeToJoy: Song = {
  name: 'Ode to Joy',
  patch: 'Brass',
  bpm: 110,
  notes: merge(seq(odeMelody), seq(odeBass, 75)),
};

// -------- Song 3: FM Arpeggio (original demo) --------
// Chord cycle Am - F - C - G, eighth-note arpeggios with a sustained pad note.
function arpOverChord(root: string, notes: string[], startBeat: number, velocity = 95): NoteEvent[] {
  const events: NoteEvent[] = [];
  // Pad (root held).
  events.push({
    time: startBeat,
    note: nameToMidi(root),
    duration: 3.6,
    velocity: 60,
  });
  // Eight eighth notes cycling through the chord tones up and down.
  const seqNotes = [...notes, ...notes.slice().reverse()];
  for (let i = 0; i < 8; i++) {
    events.push({
      time: startBeat + i * 0.5,
      note: nameToMidi(seqNotes[i % seqNotes.length]),
      duration: 0.45,
      velocity,
    });
  }
  return events;
}

const arpEvents: NoteEvent[] = [
  ...arpOverChord('A2', ['A3', 'C4', 'E4', 'A4'], 0),
  ...arpOverChord('F2', ['F3', 'A3', 'C4', 'F4'], 4),
  ...arpOverChord('C3', ['C4', 'E4', 'G4', 'C5'], 8),
  ...arpOverChord('G2', ['G3', 'B3', 'D4', 'G4'], 12),
  ...arpOverChord('A2', ['A3', 'C4', 'E4', 'A4'], 16),
  ...arpOverChord('F2', ['F3', 'A3', 'C4', 'F4'], 20),
  // Final sustained chord.
  { time: 24, note: nameToMidi('C3'), duration: 6, velocity: 70 },
  { time: 24, note: nameToMidi('E3'), duration: 6, velocity: 70 },
  { time: 24, note: nameToMidi('G3'), duration: 6, velocity: 70 },
  { time: 24, note: nameToMidi('C4'), duration: 6, velocity: 90 },
  { time: 24, note: nameToMidi('E4'), duration: 6, velocity: 90 },
  { time: 24, note: nameToMidi('G4'), duration: 6, velocity: 90 },
];

export const fmArpeggio: Song = {
  name: 'FM Arpeggio',
  patch: 'E-Piano',
  bpm: 100,
  notes: arpEvents.sort((a, b) => a.time - b.time),
};

// -------- Song 4: Bell Tower (showcase the Bell patch) --------
const bellTower: Song = {
  name: 'Bell Tower',
  patch: 'Bell',
  bpm: 80,
  notes: [
    { time: 0, note: nameToMidi('C5'), duration: 2, velocity: 110 },
    { time: 2, note: nameToMidi('G4'), duration: 2, velocity: 90 },
    { time: 4, note: nameToMidi('E5'), duration: 2, velocity: 105 },
    { time: 6, note: nameToMidi('C5'), duration: 2, velocity: 95 },
    { time: 8, note: nameToMidi('G5'), duration: 2, velocity: 110 },
    { time: 10, note: nameToMidi('E5'), duration: 2, velocity: 90 },
    { time: 12, note: nameToMidi('C5'), duration: 2, velocity: 100 },
    { time: 14, note: nameToMidi('G4'), duration: 2, velocity: 85 },
    // Low bell cluster to finish.
    { time: 16, note: nameToMidi('C3'), duration: 6, velocity: 100 },
    { time: 16, note: nameToMidi('G3'), duration: 6, velocity: 80 },
    { time: 16, note: nameToMidi('C4'), duration: 6, velocity: 90 },
  ],
};

export const DEMO_SONGS: Song[] = [twinkle, odeToJoy, fmArpeggio, bellTower];
