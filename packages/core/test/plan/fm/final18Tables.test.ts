import { describe, expect, it } from 'vitest';
import { FM_FINAL18 } from '../../../src/rules';
import { FINAL18_KM, FINAL18_RACE_KM, FINAL18_RACE_TIME, FINAL18_TIME } from '../../../src/plan/fm/final18Tables';

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('Final 18 by km (Table 14.7)', () => {
  it('keeps the printed fractions and session order', () => {
    expect(range(1, 17).map((w) => FINAL18_KM[w]?.p)).toEqual(FM_FINAL18.fractions);
    expect(range(1, 17).map((w) => FINAL18_KM[w]?.sessions.map((s) => s.slot).join())).toEqual([
      'long,day4', 'day4', 'long,day4', 'long,day4', 'long,day4', 'day4', 'long', 'long,day4', 'long',
      'long,day4', 'long', 'long,day4', 'day4', 'long,day4', 'day4', 'long,day4', 'day4']);
  });
  it('reads ranges as their upper value and wk 3 as a race slot', () => {
    expect(FINAL18_KM[1]?.sessions[0]?.cell.pieces).toEqual([{ z: 'L', km: 30, maxMin: 150 }]);
    expect(FINAL18_KM[3]?.sessions[0]).toMatchObject({ raceSlot: true });
    expect(FINAL18_KM[1]?.sessions[1]?.cell.pieces).toEqual([{ z: 'E', min: 10 }, { z: 'M', km: 18 }]);
  });
  it('race week: day 4 is 50 min (D15)', () => {
    expect(FINAL18_RACE_KM.minutes).toEqual({ 7: 90, 6: 60, 4: 50, 3: 30, 2: 30, 1: 30 });
  });
});

describe('Final 18 by time (Table 14.8)', () => {
  it('runs two sessions in the printed order: the first on the long-run day', () => {
    for (const w of range(1, 17)) if (FINAL18_TIME[w]?.sessions.length === 2) expect(FINAL18_TIME[w]?.sessions.map((s) => s.slot), `week ${w}`).toEqual(['long', 'day4']);
  });
  it('has weeks 1…15 with p = 1, the last two full weeks with the fractions of the km table, and 1 or 2 sessions', () => {
    for (const w of range(1, 17)) {
      expect(FINAL18_TIME[w]?.p).toBe(w < 16 ? 1 : FM_FINAL18.fractions[w - 1]);
      expect([1, 2]).toContain(FINAL18_TIME[w]?.sessions.length);
    }
  });
  it('expands TIR 15-10-5 (wk 1)', () => {
    expect(FINAL18_TIME[1]?.sessions[1]?.cell.pieces).toEqual([
      { z: 'E', min: 10 }, { tMin: [5, 5, 5], restMin: 1 }, { rest: 1 },
      { z: 'I', totalMin: 10, repMin: 2, jogMin: 2 }, { z: 'R', totalMin: 5, repMin: 1, jogMin: 2 }, { z: 'E', min: 10 }]);
  });
  it('expands 15 min of I into 5 × 3 min (wk 3, 10, 13), 10 min into 5 × 2 min, each jog as long as the rep (p369)', () => {
    const i = (w: number) => FINAL18_TIME[w]?.sessions.flatMap((s) => s.cell.pieces).find((p) => 'z' in p && p.z === 'I');
    for (const w of [3, 10, 13]) expect(i(w), `week ${w}`).toEqual({ z: 'I', totalMin: 15, repMin: 3, jogMin: 3 });
    for (const w of [1, 5, 8, 12]) expect(i(w), `week ${w}`).toEqual({ z: 'I', totalMin: 10, repMin: 2, jogMin: 2 });
  });
  it('reads EM 60-40 as 60 min E then 40 min M (D18)', () => {
    expect(FINAL18_TIME[2]?.sessions[0]?.cell.pieces).toEqual([{ z: 'E', min: 60 }, { z: 'M', min: 40 }]);
  });
  it('expands MT, TL, T and the race slots', () => {
    expect(FINAL18_TIME[4]?.sessions[0]?.cell.pieces).toEqual([
      { z: 'M', min: 60 }, { tMin: [5, 5, 5], restMin: 1 }]); // starts at M, as printed: only a session that starts with T warms up (p369)
    expect(FINAL18_TIME[2]?.sessions[1]?.cell.pieces).toEqual([
      { z: 'E', min: 10 }, { tMin: [10, 10, 10, 10], restMin: 2 }, { z: 'E', min: 60 }]);
    expect(FINAL18_TIME[8]?.sessions[1]?.cell.pieces).toEqual([
      { z: 'E', min: 10 }, { tMin: [20, 20, 10, 10], restMin: 2 }]);
    expect(FINAL18_TIME[6]?.sessions[1]).toMatchObject({ raceSlot: true });
    expect(FINAL18_TIME[15]?.sessions[1]).toMatchObject({ raceSlot: true });
    expect(FINAL18_TIME[16]?.sessions[0]?.cell.pieces).toEqual([{ z: 'M', min: 80 }, { z: 'E', min: 60 }]);
  });
  it('race week: 90, 60, T 20, 60, 40, 30, 30 min', () => {
    expect(FINAL18_RACE_TIME.minutes).toEqual({ 7: 90, 6: 60, 4: 60, 3: 40, 2: 30, 1: 30 });
  });
});
