import { describe, expect, it } from 'vitest';
import { HM_WEEKS, hmNativeWeek, hmPhaseLengths } from '../../../src/index';

describe('hmPhaseLengths', () => {
  it.each([
    [12, { I: 0, II: 4, III: 4, IV: 4 }],
    [15, { I: 0, II: 5, III: 5, IV: 5 }],
    [17, { I: 0, II: 5, III: 6, IV: 6 }],
    [18, { I: 0, II: 6, III: 6, IV: 6 }],
    [24, { I: 6, II: 6, III: 6, IV: 6 }],
    [26, { I: 8, II: 6, III: 6, IV: 6 }],
  ])('splits %i weeks into the book phases (DANIELS p300–309)', (n, phases) => {
    expect(hmPhaseLengths(n)).toEqual(phases);
  });

  it('sums to n and keeps every phase from II on ≥ 4 weeks, for 12–26 weeks', () => {
    for (let n = 12; n <= 26; n++) {
      const p = hmPhaseLengths(n);
      expect(p.I + p.II + p.III + p.IV).toBe(n);
      expect(Math.min(p.II, p.III, p.IV)).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('hmNativeWeek', () => {
  it('maps a 24-week plan one to one', () => {
    for (let k = 1; k <= 24; k++) expect(hmNativeWeek(24, k)).toBe(k);
  });

  it('maps extra base weeks to week 1 and the last week to 24', () => {
    expect(hmNativeWeek(26, 1)).toBe(1);
    expect(hmNativeWeek(26, 3)).toBe(1);
    expect(hmNativeWeek(26, 26)).toBe(24);
  });

  it('keeps the last native weeks of each phase in a short plan', () => {
    expect([1, 4, 5, 8, 9, 12].map((k) => hmNativeWeek(12, k))).toEqual([9, 12, 15, 18, 21, 24]);
  });

  it('ends every plan of 12–26 weeks on native week 24, never going back', () => {
    for (let n = 12; n <= 26; n++) {
      const weeks = Array.from({ length: n }, (_, i) => hmNativeWeek(n, i + 1));
      expect(weeks.at(-1)).toBe(24);
      for (let i = 1; i < n; i++) expect(weeks[i]).toBeGreaterThanOrEqual(weeks[i - 1] ?? 0);
    }
  });
});

describe('HM_WEEKS', () => {
  it('has native weeks 1–24 in the book phases', () => {
    const phases = Array.from({ length: 24 }, (_, i) => HM_WEEKS[i + 1]?.phase).join('');
    expect(phases).toBe('I'.repeat(6) + 'II'.repeat(6) + 'III'.repeat(6) + 'IV'.repeat(6));
  });

  it('puts the long-run-day code at offset 0 and other Q on days 1–6, one session per day', () => {
    for (let w = 1; w <= 21; w++) {
      const days = HM_WEEKS[w]?.fromLong.map(([d]) => d) ?? [];
      expect(days[0], `week ${w}`).toBe(0);
      expect(days.slice(1).every((d) => d >= 1 && d <= 6), `week ${w}`).toBe(true);
      expect(new Set(days).size, `week ${w}`).toBe(days.length);
    }
  });

  it('places weeks 22–24 by days before the race, inside their own week, one session per day', () => {
    for (const [w, lo, hi] of [[22, 14, 20], [23, 7, 13], [24, 0, 6]] as const) {
      const spec = HM_WEEKS[w];
      expect(spec?.fromLong, `week ${w}`).toEqual([]);
      const days = spec?.fromRace?.map(([d]) => d) ?? [];
      expect(days.every((d) => d >= lo && d <= hi), `week ${w}`).toBe(true);
      expect(new Set(days).size, `week ${w}`).toBe(days.length);
    }
    expect(HM_WEEKS[24]?.fromRace).toContainEqual([4, 'T1600x3']);
    expect(HM_WEEKS[24]?.fromRace).toContainEqual([0, 'race']);
  });

  it('gives strides: 10 on 3 E days in Phase I, then on the days the book marks (6ST / 8ST), none from week 22 (p300–311)', () => {
    expect(HM_WEEKS[1]?.strides).toEqual({ count: 10, days: 3 });
    const on = (w: number) => HM_WEEKS[w]?.stridesOn ?? [];
    expect([7, 8, 9, 10, 11, 12].map(on)).toEqual([[[6, 6]], [], [], [[6, 6]], [[6, 6]], []]);
    expect([13, 14, 15, 16, 17, 18].map(on)).toEqual([
      [[1, 6], [6, 6]], [[1, 6], [6, 6]], [[1, 6], [5, 6]], [[1, 6], [6, 6]], [[1, 6], [6, 6]], [[1, 6]],
    ]);
    expect([19, 20, 21].map(on)).toEqual([[[1, 8], [5, 6]], [[1, 8], [5, 6]], [[1, 8]]]);
    for (const w of [22, 23, 24]) expect(HM_WEEKS[w]?.strides ?? HM_WEEKS[w]?.stridesOn, `week ${w}`).toBeUndefined();
  });

  it('follows the approved table for the Q days', () => {
    const II = [7, 8, 9, 10, 11, 12].map((w) => HM_WEEKS[w]?.fromLong);
    expect(II).toEqual([
      [[0, 'L'], [2, 'Rset'], [5, 'TR1']],
      [[0, 'L'], [2, 'R200'], [5, 'T3200R']],
      [[0, 'M'], [3, 'Rset'], [6, 'T56R']],
      [[0, 'L90'], [2, 'R400'], [5, 'RTR']],
      [[0, 'L'], [2, 'Rset'], [5, 'T3200R']],
      [[0, 'M'], [2, 'R200'], [5, 'TR1']],
    ]);
    const III = [13, 14, 15, 16, 17, 18].map((w) => HM_WEEKS[w]?.fromLong);
    expect(III).toEqual([
      [[0, 'L'], [3, 'H3'], [4, 'T1600']],
      [[0, 'M'], [3, 'I1000'], [4, 'T20R6']],
      [[0, 'L'], [3, 'H4'], [4, 'T3200']],
      [[0, 'M'], [3, 'H2'], [4, 'T20R6']],
      [[0, 'L'], [3, 'I1000'], [4, 'T1600R']],
      [[0, 'M'], [3, 'H5'], [4, 'T20R4']],
    ]);
    expect(HM_WEEKS[19]?.fromLong).toEqual([[0, 'MTM'], [4, 'TET']]);
    expect(HM_WEEKS[22]?.fromRace).toEqual([[20, 'L22'], [17, 'T5'], [14, 'M60']]);
    expect(HM_WEEKS[23]?.fromRace).toEqual([[10, 'T10'], [7, 'E90']]);
  });
});
