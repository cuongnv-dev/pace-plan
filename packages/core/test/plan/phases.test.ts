import { describe, expect, it } from 'vitest';
import { phaseLengths, phaseOfWeek } from '../../src/index';

// Spec 7.3 table: N, I, II, III, IV, taper HM, taper FM.
const TABLE = [
  [8, 3, 0, 2, 3, 1, 1],
  [10, 3, 0, 4, 3, 1, 2],
  [12, 3, 3, 3, 3, 1, 2],
  [14, 4, 3, 4, 3, 1, 2],
  [16, 4, 3, 6, 3, 1, 2],
  [18, 4, 4, 6, 4, 1, 2],
  [20, 4, 6, 6, 4, 2, 3],
] as const;

describe('phaseLengths', () => {
  it.each(TABLE)('matches spec 7.3 phase table for N = %i', (n, I, II, III, IV, taperHM, taperFM) => {
    expect(phaseLengths(n, 'HM', false)).toEqual({ I, II, III, IV, taper: taperHM });
    expect(phaseLengths(n, 'FM', false)).toEqual({ I, II, III, IV, taper: taperFM });
  });

  it.each([9, 13, 19])('sums to N for odd N = %i, taper per D2a', (n) => {
    const hm = phaseLengths(n, 'HM', false);
    expect(hm.I + hm.II + hm.III + hm.IV).toBe(n);
    expect(hm.taper).toBe(1);
    expect(phaseLengths(n, 'FM', false).taper).toBe(n >= 10 ? 2 : 1);
  });

  it('moves weeks into Phase I on a low base, then merges a single Phase II week into III', () => {
    expect(phaseLengths(16, 'FM', true)).toEqual({ I: 6, II: 0, III: 7, IV: 3, taper: 2 });
    expect(phaseLengths(12, 'HM', true)).toEqual({ I: 4, II: 2, III: 3, IV: 3, taper: 1 });
  });

  it('never leaves Phase III below 2 weeks, and keeps the taper inside Phase IV', () => {
    for (let n = 8; n <= 21; n++) {
      for (const goal of ['HM', 'FM'] as const) {
        for (const lowBase of [false, true]) {
          const p = phaseLengths(n, goal, lowBase);
          expect(p.III).toBeGreaterThanOrEqual(2);
          expect(p.I + p.II + p.III + p.IV).toBe(n);
          expect(p.taper).toBeLessThanOrEqual(p.IV);
          expect(p.II === 1).toBe(false);
        }
      }
    }
  });
});

describe('phaseOfWeek', () => {
  it('runs I → II → III → IV in order; week 0 is pre', () => {
    const lengths = phaseLengths(12, 'HM', false);
    expect([0, 1, 3, 4, 6, 7, 9, 10, 12].map((i) => phaseOfWeek(lengths, i))).toEqual([
      'pre', 'I', 'I', 'II', 'II', 'III', 'III', 'IV', 'IV',
    ]);
  });
});
