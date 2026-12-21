import { describe, expect, it } from 'vitest';
import { FM_2Q, FM_CYCLE4, FM_FINAL12, FM_FINAL18, pacesForVdot, VDOT_LIMITS } from '../src/index';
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

  it.each([[27, 395, 375], [28, 385, 365], [29, 370, 350]])('follows book Table 5.3 for I and R within 2 s/km at VDOT %s (owner 2026-12-21)', (vdot, i, r) => {
    const { I, R } = pacesForVdot(vdot);
    expect(Math.abs(I - i)).toBeLessThanOrEqual(2);
    expect(Math.abs(R - r)).toBeLessThanOrEqual(2);
  });

  // Training blocks may sit below the input minimum of 30 (spec 7.3): the 4-week cycle starts at -3.
  const LOWEST = VDOT_LIMITS.min + Math.min(...[FM_2Q, FM_CYCLE4, FM_FINAL12, FM_FINAL18].flatMap((p) => p.vdotOffset.map(([, offset]) => offset)));
  const range = Array.from({ length: 85 - LOWEST + 1 }, (_, i) => LOWEST + i);

  it('starts at VDOT 27, the lowest a training block uses', () => expect(LOWEST).toBe(27));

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

  it('has no jump: VDOT 0.1 apart differ by < 1.5 s/km in every zone, 27–85', () => {
    for (let v = LOWEST; v < 85; v = Math.round((v + 0.1) * 10) / 10) {
      const a = pacesForVdot(v);
      const b = pacesForVdot(v + 0.1);
      const pairs: [number, number][] = [[a.E.fast, b.E.fast], [a.E.slow, b.E.slow], [a.M, b.M], [a.T, b.T], [a.I, b.I], [a.R, b.R]];
      for (const [x, y] of pairs) expect(Math.abs(x - y)).toBeLessThan(1.5);
    }
  });
});
