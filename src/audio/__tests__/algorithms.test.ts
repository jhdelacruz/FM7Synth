import { describe, it, expect } from 'vitest';
import { ALGORITHMS, getAlgorithm, NUM_ALGORITHMS } from '../algorithms';

describe('algorithms table', () => {
  it('has exactly 32 algorithms', () => {
    expect(ALGORITHMS).toHaveLength(32);
    expect(NUM_ALGORITHMS).toBe(32);
  });

  it('IDs are 1..32 in order', () => {
    ALGORITHMS.forEach((a, i) => expect(a.id).toBe(i + 1));
  });

  it('all carrier/modulator indices are within 0..5', () => {
    for (const a of ALGORITHMS) {
      for (const c of a.carriers) {
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThan(6);
      }
      for (const [m, c] of a.modulations) {
        expect(m).toBeGreaterThanOrEqual(0);
        expect(m).toBeLessThan(6);
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThan(6);
      }
      if (a.feedback !== null) {
        expect(a.feedback).toBeGreaterThanOrEqual(0);
        expect(a.feedback).toBeLessThan(6);
      }
    }
  });

  it('every algorithm has at least one carrier', () => {
    for (const a of ALGORITHMS) {
      expect(a.carriers.length).toBeGreaterThan(0);
    }
  });

  it('every operator appears somewhere (as carrier or in a modulation edge or feedback)', () => {
    for (const a of ALGORITHMS) {
      const present = new Set<number>();
      a.carriers.forEach((c) => present.add(c));
      a.modulations.forEach(([m, c]) => {
        present.add(m);
        present.add(c);
      });
      if (a.feedback !== null) present.add(a.feedback);
      for (let op = 0; op < 6; op++) expect(present.has(op)).toBe(true);
    }
  });

  it('algorithm 32 has 6 carriers and no modulations', () => {
    const a = getAlgorithm(32);
    expect(a.carriers).toHaveLength(6);
    expect(a.modulations).toHaveLength(0);
  });

  it('getAlgorithm clamps out-of-range IDs', () => {
    expect(getAlgorithm(0).id).toBe(1);
    expect(getAlgorithm(33).id).toBe(32);
    expect(getAlgorithm(-5).id).toBe(1);
  });

  it('modulation edges are unique within an algorithm', () => {
    for (const a of ALGORITHMS) {
      const seen = new Set<string>();
      for (const [m, c] of a.modulations) {
        const key = `${m}->${c}`;
        expect(seen.has(key)).toBe(false);
        seen.add(key);
      }
    }
  });
});
