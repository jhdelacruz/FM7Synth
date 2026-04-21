import { describe, it, expect } from 'vitest';
import { defaultPatch, migratePatch, midiToHz, PATCH_VERSION } from '../patch';

describe('defaultPatch', () => {
  it('has 6 operators and the current version', () => {
    const p = defaultPatch();
    expect(p.version).toBe(PATCH_VERSION);
    expect(p.operators).toHaveLength(6);
    expect(p.algorithm).toBeGreaterThanOrEqual(1);
    expect(p.algorithm).toBeLessThanOrEqual(32);
  });

  it('every operator has a valid envelope', () => {
    const p = defaultPatch();
    for (const op of p.operators) {
      expect(op.envelope.rates).toHaveLength(4);
      expect(op.envelope.levels).toHaveLength(4);
      for (const r of op.envelope.rates) expect(r).toBeGreaterThanOrEqual(0);
      for (const l of op.envelope.levels) expect(l).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('migratePatch', () => {
  it('returns default on null/undefined/non-object', () => {
    expect(migratePatch(null).version).toBe(PATCH_VERSION);
    expect(migratePatch(undefined).version).toBe(PATCH_VERSION);
    expect(migratePatch(42).version).toBe(PATCH_VERSION);
  });

  it('returns default on missing version', () => {
    expect(migratePatch({}).version).toBe(PATCH_VERSION);
  });

  it('returns patch unchanged when version matches', () => {
    const p = defaultPatch();
    const out = migratePatch(p);
    expect(out).toBe(p);
  });

  it('falls back to default on unknown version', () => {
    expect(migratePatch({ version: 999 }).version).toBe(PATCH_VERSION);
  });
});

describe('midiToHz', () => {
  it('A4 (69) = 440 Hz', () => {
    expect(midiToHz(69)).toBeCloseTo(440, 5);
  });

  it('A5 (81) = 880 Hz', () => {
    expect(midiToHz(81)).toBeCloseTo(880, 5);
  });

  it('C4 (60) ≈ 261.63 Hz', () => {
    expect(midiToHz(60)).toBeCloseTo(261.626, 2);
  });
});
