import { describe, expect, it } from 'vitest';
import { pacesForVdot, VDOT_LIMITS } from '../src/index';
import fixtures from './fixtures/vdoto2.json';

// Fixtures below VDOT_LIMITS.min stay for the VDOT tests; their paces need the book's low-VDOT rule.
const inRange = fixtures.results.filter((r) => r.vdot >= VDOT_LIMITS.min);

describe('pacesForVdot', () => {
  it.todo('matches vdoto2 below VDOT 39 once the book’s low-VDOT rule is in (fixtures 30.0–33.2 are 8–29 s/km off today)');

  it('has fixtures to check against', () => {
    expect(inRange.length).toBeGreaterThanOrEqual(9);
  });

  it.each(inRange.map((r) => [r.vdot, r.paces] as const))('matches vdoto2 within 2 s/km at VDOT %s', (vdot, expected) => {
    const p = pacesForVdot(vdot);
    expect(Math.abs(p.E.fast - expected.E.fast)).toBeLessThanOrEqual(2);
    expect(Math.abs(p.E.slow - expected.E.slow)).toBeLessThanOrEqual(2);
    expect(Math.abs(p.M - expected.M)).toBeLessThanOrEqual(2);
    expect(Math.abs(p.T - expected.T)).toBeLessThanOrEqual(2);
    expect(Math.abs(p.I - expected.I)).toBeLessThanOrEqual(2);
    expect(Math.abs(p.R - expected.R)).toBeLessThanOrEqual(2);
  });

  it('matches the third-party check at VDOT 49.8: M 4:32, T 4:16, I 3:55 (±2 s)', () => {
    const p = pacesForVdot(49.8);
    expect(Math.abs(p.M - 272)).toBeLessThanOrEqual(2);
    expect(Math.abs(p.T - 256)).toBeLessThanOrEqual(2);
    expect(Math.abs(p.I - 235)).toBeLessThanOrEqual(2);
  });

  const range = Array.from({ length: VDOT_LIMITS.max - VDOT_LIMITS.min + 1 }, (_, i) => VDOT_LIMITS.min + i);

  it.each(range)('orders E.slow > E.fast > M > T > I > R, all finite and positive, at VDOT %s', (vdot) => {
    const { E, M, T, I, R } = pacesForVdot(vdot);
    for (const x of [E.slow, E.fast, M, T, I, R]) {
      expect(Number.isFinite(x)).toBe(true);
      expect(x).toBeGreaterThan(0);
    }
    expect(E.slow).toBeGreaterThan(E.fast);
    expect(E.fast).toBeGreaterThan(M);
    expect(M).toBeGreaterThan(T);
    expect(T).toBeGreaterThan(I);
    expect(I).toBeGreaterThan(R);
  });
});
