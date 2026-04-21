import { describe, it, expect } from 'vitest';
import {
  Envelope,
  EnvStage,
  rateIncrement,
  rateToSeconds,
  normalizeLevel,
} from '../envelope';

describe('rateIncrement / rateToSeconds', () => {
  it('higher rate -> faster (shorter time)', () => {
    expect(rateToSeconds(99)).toBeLessThan(rateToSeconds(50));
    expect(rateToSeconds(50)).toBeLessThan(rateToSeconds(0));
  });

  it('rate 99 ≈ 40ms', () => {
    expect(rateToSeconds(99)).toBeCloseTo(0.04, 3);
  });

  it('increment * seconds * sampleRate ≈ 1', () => {
    const sr = 44100;
    const inc = rateIncrement(50, sr);
    expect(inc * rateToSeconds(50) * sr).toBeCloseTo(1, 5);
  });
});

describe('normalizeLevel', () => {
  it('clamps and scales 0..99 -> 0..1', () => {
    expect(normalizeLevel(0)).toBe(0);
    expect(normalizeLevel(99)).toBe(1);
    expect(normalizeLevel(50)).toBeCloseTo(50 / 99, 5);
    expect(normalizeLevel(-10)).toBe(0);
    expect(normalizeLevel(500)).toBe(1);
  });
});

describe('Envelope', () => {
  it('starts idle at 0', () => {
    const env = new Envelope(
      { rates: [99, 99, 99, 99], levels: [99, 50, 25, 0] },
      44100,
    );
    expect(env.getStage()).toBe(EnvStage.Idle);
    expect(env.tick()).toBe(0);
  });

  it('advances attack -> decay1 -> decay2 -> sustain on noteOn', () => {
    const env = new Envelope(
      { rates: [99, 99, 99, 99], levels: [99, 50, 25, 0] },
      44100,
    );
    env.noteOn();
    // A few thousand ticks should be enough to traverse three fast stages.
    let last = 0;
    for (let i = 0; i < 5000; i++) last = env.tick();
    expect(env.getStage()).toBe(EnvStage.Sustain);
    expect(last).toBeCloseTo(25 / 99, 2);
  });

  it('releases to level[3] on noteOff', () => {
    const env = new Envelope(
      { rates: [99, 99, 99, 99], levels: [99, 99, 99, 0] },
      44100,
    );
    env.noteOn();
    for (let i = 0; i < 3000; i++) env.tick();
    expect(env.getStage()).toBe(EnvStage.Sustain);
    env.noteOff();
    expect(env.getStage()).toBe(EnvStage.Release);
    for (let i = 0; i < 3000; i++) env.tick();
    expect(env.getStage()).toBe(EnvStage.Idle);
  });

  it('noteOff from idle is a no-op', () => {
    const env = new Envelope(
      { rates: [50, 50, 50, 50], levels: [99, 80, 70, 0] },
      44100,
    );
    env.noteOff();
    expect(env.getStage()).toBe(EnvStage.Idle);
  });
});
