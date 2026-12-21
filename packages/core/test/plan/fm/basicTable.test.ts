import { describe, expect, it } from 'vitest';
import { BASIC } from '../../../src/rules';
import { BASIC_RACE, BASIC_TABLE, type BasicCell } from '../../../src/plan/fm/basicTable';

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('Basic table (Table 14.2)', () => {
  it('has A–E for weeks 18–10 and Q1/Q2 for 9–2', () => {
    for (const w of range(10, 18)) expect(Object.keys(BASIC_TABLE[w] ?? {}).sort()).toEqual(['A', 'B', 'C', 'D', 'E']);
    for (const w of range(2, 9)) expect(Object.keys(BASIC_TABLE[w] ?? {}).sort()).toEqual(['q1', 'q2']);
    expect(BASIC.nativeWeeks).toBe(18);
  });
  it('reads wk 18 A as 15 × 1:00 E with 1:00 walk; B repeats A', () => {
    const w = BASIC_TABLE[18] as { A: BasicCell; B: BasicCell };
    expect(w.A.pieces).toEqual([{ x: 15, run: { z: 'E', min: 1 }, walkMin: 1 }]);
    expect(w.B).toEqual(w.A);
  });
  it('wk 18–14 D repeats the row above it, C (photo 146, p317)', () => {
    for (const n of [18, 17, 16, 15, 14]) {
      const w = BASIC_TABLE[n] as { A: BasicCell; C: BasicCell; D: BasicCell };
      expect(w.D, `week ${n}`).toEqual(w.C);
      expect(w.D, `week ${n}`).not.toEqual(w.A);
    }
  });
  it('reads the 9–2 long runs as minutes (wk 4 L 150, wk 7 M 105, wk 3 M 135)', () => {
    expect([BASIC_TABLE[4], BASIC_TABLE[7], BASIC_TABLE[3]].map((w) => (w as { q1: BasicCell }).q1.pieces))
      .toEqual([[{ z: 'E', min: 150 }], [{ z: 'M', min: 105 }], [{ z: 'M', min: 135 }]]);
    expect((BASIC_TABLE[4] as { q1: BasicCell }).q1.long).toBe(true);
  });
  it('takes the upper value of ranges (wk 14 E: 3 × 4:00 E w/ 4:00 W + 20 min E + 6 min W)', () => {
    expect((BASIC_TABLE[14] as { E: BasicCell }).E.pieces).toEqual([{ x: 3, run: { z: 'E', min: 4 }, walkMin: 4 }, { z: 'E', min: 20 }, { z: 'W', min: 6 }]);
  });
  it('wk 13–12 B and D are 3 × 10:00 E w/ 5:00 W; C repeats A; wk 12 E ends 30 E + 6 W', () => {
    const w = BASIC_TABLE[13] as { A: BasicCell; B: BasicCell; C: BasicCell; D: BasicCell };
    expect(w.B.pieces).toEqual([{ x: 3, run: { z: 'E', min: 10 }, walkMin: 5 }]);
    expect(w.D).toEqual(w.B);
    expect(w.C).toEqual(w.A);
    expect((BASIC_TABLE[12] as { E: BasicCell }).E.pieces.slice(-2)).toEqual([{ z: 'E', min: 30 }, { z: 'W', min: 6 }]);
  });
  it('wk 13 A has the strides and wk 11 E a continuous 20:00 T', () => {
    expect((BASIC_TABLE[13] as { A: BasicCell }).A.pieces).toEqual([
      { z: 'E', min: 5 }, { z: 'W', min: 3 }, { x: 5, run: { z: 'T', min: 3 }, walkMin: 2 }, { st: 10 }]);
    expect((BASIC_TABLE[11] as { E: BasicCell }).E.pieces).toContainEqual({ z: 'T', min: 20 });
  });
  it('wk 10: E ends with 20 E, C is the race slot; wk 11 C is not', () => {
    expect((BASIC_TABLE[10] as { E: BasicCell }).E.pieces.at(-1)).toEqual({ z: 'E', min: 20 });
    expect((BASIC_TABLE[10] as { C: BasicCell }).C.raceSlot).toBe(true);
    expect((BASIC_TABLE[11] as { C: BasicCell }).C.raceSlot).toBeUndefined();
  });
  it('race week: 90, 60, Q2, 45, 30, 30, 30', () => {
    expect(BASIC_RACE.minutes).toEqual({ 7: 90, 6: 60, 4: 45, 3: 30, 2: 30, 1: 30 });
    expect(BASIC_RACE.q2.pieces).toEqual([{ z: 'E', min: 10 }, { tMin: [5, 5, 5, 5], restMin: 2 }, { z: 'E', min: 10 }]);
  });
});
