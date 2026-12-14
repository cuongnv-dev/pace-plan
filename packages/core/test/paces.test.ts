import { describe, expect, it } from 'vitest';
import { pacesForVdot } from '../src/index';
import book from './fixtures/daniels-table-5-2.json';

const ZONES = ['M', 'T', 'I', 'R'] as const;

describe('pacesForVdot', () => {
  it('has book rows to check against', () => {
    expect(book.rows.length).toBeGreaterThanOrEqual(15);
  });

  it.each(book.rows.map((r) => [r.vdot, r] as const))('matches book Table 5.2 within 2 s/km at VDOT %s', (vdot, row) => {
    const p = pacesForVdot(vdot);
    const [fast, slow] = row.E ?? [];
    if (fast !== undefined && slow !== undefined) {
      expect(Math.abs(p.E.fast - fast)).toBeLessThanOrEqual(2);
      expect(Math.abs(p.E.slow - slow)).toBeLessThanOrEqual(2);
    }
    for (const z of ZONES) {
      const want = row[z];
      if (want !== null) expect(Math.abs(p[z] - want)).toBeLessThanOrEqual(2);
    }
  });

  it('matches the third-party check at VDOT 49.8: M 4:32, T 4:16, I 3:55 (±2 s)', () => {
    const p = pacesForVdot(49.8);
    expect(Math.abs(p.M - 272)).toBeLessThanOrEqual(2);
    expect(Math.abs(p.T - 256)).toBeLessThanOrEqual(2);
    expect(Math.abs(p.I - 235)).toBeLessThanOrEqual(2);
  });

  // 28: training blocks may sit up to 3 below the input minimum of 30 (spec 7.3).
  const range = Array.from({ length: 85 - 28 + 1 }, (_, i) => 28 + i);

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

  it('has no jump: VDOT 0.1 apart differ by < 1.5 s/km in every zone, 28–85', () => {
    for (let v = 28; v < 85; v = Math.round((v + 0.1) * 10) / 10) {
      const a = pacesForVdot(v);
      const b = pacesForVdot(v + 0.1);
      const pairs: [number, number][] = [[a.E.fast, b.E.fast], [a.E.slow, b.E.slow], [a.M, b.M], [a.T, b.T], [a.I, b.I], [a.R, b.R]];
      for (const [x, y] of pairs) expect(Math.abs(x - y)).toBeLessThan(1.5);
    }
  });
});
