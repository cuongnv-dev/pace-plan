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

  it('gives strides: 10 on 3 E days in Phase I, 6 on 2 days in weeks 7–21, none from week 22 (DANIELS p300–302)', () => {
    expect(HM_WEEKS[1]?.strides).toEqual({ count: 10, days: 3 });
    expect(HM_WEEKS[7]?.strides).toEqual({ count: 6, days: 2 });
    expect(HM_WEEKS[21]?.strides).toEqual({ count: 6, days: 2 });
    for (const w of [22, 23, 24]) expect(HM_WEEKS[w]?.strides, `week ${w}`).toBeUndefined();
  });

  it('follows the approved table for the Q days', () => {
    expect(HM_WEEKS[9]?.fromLong).toEqual([[0, 'M'], [2, 'R'], [5, 'TR']]);
    expect(HM_WEEKS[13]?.fromLong).toEqual([[0, 'L'], [3, 'H'], [4, 'T']]);
    expect(HM_WEEKS[14]?.fromLong).toEqual([[0, 'M'], [3, 'I'], [4, 'TcR']]);
    expect(HM_WEEKS[17]?.fromLong).toEqual([[0, 'L'], [3, 'I'], [4, 'T']]);
    expect(HM_WEEKS[19]?.fromLong).toEqual([[0, 'MTM'], [4, 'TET']]);
    expect(HM_WEEKS[22]?.fromRace).toEqual([[20, 'L22'], [17, 'T5'], [14, 'M60']]);
    expect(HM_WEEKS[23]?.fromRace).toEqual([[10, 'T10'], [7, 'E90']]);
  });
});
