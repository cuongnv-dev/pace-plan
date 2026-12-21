import { describe, expect, it } from 'vitest';
import { FM_2Q, FM_CYCLE4, FM_FINAL12 } from '../../../src/rules';
import { printedTotalMismatches } from './printedTotals';
import { TABLE_2Q, TABLE_4W, TABLE_F12, bandOf, type Band2Q, type Band2QFull, type BookWeek } from '../../../src/plan/fm/tables';

const B4 = (i: number) => TABLE_4W[i] as Band2Q;
const B = (i: number) => TABLE_2Q[i] as Band2QFull;
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const weeksAsc = range(2, 18) as BookWeek[];
describe('FM_2Q', () => {
  it('holds the book constants', () => {
    expect(FM_2Q).toMatchObject({ nativeWeeks: 18, mileKm: 1.609, q2AfterQ1Days: 3, lastQ1MinDaysBeforeRace: 14 });
    expect(FM_2Q.vdotOffset).toEqual([[13, -2], [7, -1], [1, 0]]);
    expect(FM_2Q.strides).toEqual({ count: 6, durationS: 20, q1Offsets: [1, 6], noneFromWeek: 2 });
    expect(FM_2Q.raceWeekKeep).toEqual([7, 5, 6, 4, 3, 1, 2]);
  });
});

describe('TABLE_2Q', () => {
  it('has 7 bands with weeks 18…2 and a race week', () => {
    expect(TABLE_2Q.map((b) => b.maxKm)).toEqual([65, 89, 113, 137, 162, 194, Infinity]);
    for (const b of TABLE_2Q) expect(Object.keys(b.weeks).map(Number).sort((a, c) => a - c)).toEqual(range(2, 18));
  });
  it('matches the printed session total wherever the cell is computable in miles', () => {
    expect(printedTotalMismatches(TABLE_2Q)).toEqual([]);
  });
  it('keeps the book P fractions (bands 4 and 5, wk 18…2)', () => {
    const p = (i: number) => [...weeksAsc].reverse().map((w) => B(i).weeks[w].p);
    expect(p(3)).toEqual([.8, .8, .9, .9, .9, .8, 1, .9, .8, 1, .9, .9, 1, .9, .8, .8, .7]);
    expect(p(4)).toEqual([.8, .8, .9, .9, .8, .9, 1, 1, .8, 1, 1, .9, 1, .8, .9, .8, .7]);
  });
  it('marks the bold cells optional (band 2: Q1 wk 17, 9, 5; Q2 wk 15, 12, 7, 3; band 6 wk 9 Q1)', () => {
    const opt = (b: number) =>
      weeksAsc.flatMap((w) => (['q1', 'q2'] as const).filter((q) => B(b).weeks[w][q].optional).map((q) => `${w}${q}`));
    expect(opt(1).sort()).toEqual(['12q2', '15q2', '17q1', '3q2', '5q1', '7q2', '9q1']);
    expect(opt(5)).toContain('9q1');
    expect(opt(6)).not.toContain('17q1');
  });
  it('reads band 7 wk 6 Q2 as 3E + 4T + 4 min E + 2 x (3T w/ 3 min rest) + 2E', () => {
    expect(B(6).weeks[6].q2).toEqual({
      pieces: [{ z: 'E', mi: 3 }, { z: 'T', mi: 4 }, { z: 'E', min: 4 }, { x: 2, rep: { z: 'T', mi: 3 }, rec: { restMin: 3 } }, { z: 'E', mi: 2 }],
      mi: 15,
    });
  });
  it('picks the band by P, gaps going down', () => {
    expect([40, 65, 66, 89, 90, 137, 138, 162, 163, 194, 195].map((k) => TABLE_2Q.indexOf(bandOf(k)))).toEqual([0, 0, 1, 1, 2, 3, 4, 4, 5, 5, 6]);
  });
  it('spot-checks cells against the book', () => {
    expect(B(0).weeks[18].q1.pieces).toEqual([{ z: 'E', mi: 3 }, { z: 'M', mi: 4 }, { z: 'T', mi: 1 }, { z: 'M', mi: 1 }, { z: 'E', mi: 2 }]);
    expect(B(0).race.q2.pieces).toEqual([{ z: 'E', mi: 2 }, { x: 5, rep: { z: 'T', m: 800 }, rec: { jogMin: 2 } }, { z: 'E', mi: 1 }]);
    expect(B(2).race.minutes[1]).toBe(30);
    expect(B(1).weeks[16].q1.pieces).toEqual([{ z: 'L', maxMin: 120 }]);
    expect(B(2).weeks[16].q1.pieces).toEqual([{ z: 'L', km: 26, maxMin: 120 }]);
    expect(B(3).weeks[16].q1.pieces).toEqual([{ z: 'L', km: 29 }]);
    expect(B(0).weeks[18].q2.pieces).toEqual([
      { z: 'E', mi: 5 }, { z: 'T', mi: 2 }, { rest: 2 }, { z: 'E', mi: 1 },
      { x: 2, rep: { z: 'T', mi: 1 }, rec: { restMin: 1 } }, { z: 'E', mi: 2 },
    ]);
    expect(B(2).weeks[17].q2.pieces).toContainEqual({ x: 4, rep: { z: 'R', m: 400 }, rec: { jogM: 400 } });
    expect(B(0).weeks[17].q2.pieces).toContainEqual({ x: 6, rep: { z: 'I', min: 2 }, rec: { jogMin: 2 } });
    expect(B(4).weeks[8].q2.pieces).toContainEqual({ x: 3, rep: { z: 'I', m: 1609 }, rec: { jogMin: 4 } });
    expect(B(6).race.minutes).toEqual({ 7: 90, 6: 60, 4: 50, 3: 40, 2: 40, 1: 30 });
  });
});

describe('FM_CYCLE4 and TABLE_4W (Table 14.4)', () => {
  it('holds the book constants', () => {
    expect(FM_CYCLE4).toEqual({ nativeWeeks: 26, vdotOffset: [[19, -3], [11, -2], [1, -1]], noQWeeks: [26, 22, 18, 14, 10, 6, 2] });
  });
  it('has 7 bands with weeks 26…2', () => {
    expect(TABLE_4W.map((b) => b.maxKm)).toEqual([65, 89, 113, 137, 162, 194, Infinity]);
    for (const b of TABLE_4W) expect(Object.keys(b.weeks).map(Number).sort((a, c) => a - c)).toEqual(range(2, 26));
  });
  it('has NoQ exactly on weeks 26, 22, 18, 14, 10, 6, 2 in every band', () => {
    for (const b of TABLE_4W) expect(range(2, 26).filter((w) => 'noQ' in (b.weeks[w] ?? {}))).toEqual([2, 6, 10, 14, 18, 22, 26]);
  });
  it('matches the printed totals wherever a cell is all distance', () => {
    expect(printedTotalMismatches(TABLE_4W)).toEqual([]);
  });
  it('keeps the band 6 P fractions (wk 26…2)', () => {
    expect(range(2, 26).reverse().map((w) => B4(5).weeks[w]?.p)).toEqual(
      [.8, .9, .8, .9, 1, .8, 1, .9, .9, .8, .9, .8, 1, .9, .8, .7, .6, .9, 1, .8, .9, .9, .9, .8, .7]);
  });
  it('reads band 1 wk 15 and 11 as approved (D14)', () => {
    expect(B4(0).weeks[15]).toMatchObject({ q2: { pieces: [{ z: 'E', mi: 2 }, { x: 4, rep: { z: 'T', mi: 1 }, rec: { restMin: 1 } }, { x: 8, rep: { z: 'R', m: 200 }, rec: { jogM: 200 } }, { z: 'E', mi: 2 }] } });
    expect(B4(0).weeks[11]).toMatchObject({ q1: { pieces: [{ z: 'E', mi: 2 }, { x: 2, rep: { z: 'T', mi: 1 } }, { z: 'T', mi: 2 }, { rest: 2 }, { z: 'T', mi: 1 }, { z: 'E', mi: 1 }] } });
  });
  it('reads the typos as approved (D15): 20 jg, 200 E, 34 m, 2T + 2', () => {
    expect(B4(0).weeks[7]).toMatchObject({ q2: { pieces: expect.arrayContaining([{ x: 8, rep: { z: 'R', m: 200 }, rec: { jogM: 200 } }]) } });
    expect(B4(6).weeks[17]).toMatchObject({ q1: { pieces: [{ z: 'L', km: 34, maxMin: 150 }] } });
    expect(B4(3).weeks[15]).toMatchObject({ q1: { pieces: expect.arrayContaining([{ z: 'T', mi: 2 }, { z: 'E', mi: 2 }]) } });
  });
  it('has the race week: bands 2–7 90, 60, Q2, 60, 45, 30, 30; band 1 without day 3', () => {
    expect(B4(1).race.minutes).toEqual({ 7: 90, 6: 60, 4: 60, 3: 45, 2: 30, 1: 30 });
    expect(B4(0).race.minutes).toEqual({ 7: 90, 6: 60, 4: 60, 2: 30, 1: 30 });
    expect(B4(2).race.q2.pieces).toEqual([{ x: 3, rep: { z: 'T', mi: 1 }, rec: { restMin: 2 } }]);
  });
});

describe('FM_FINAL12 and TABLE_F12 (Table 14.9)', () => {
  it('holds the book constants', () => {
    expect(FM_FINAL12).toEqual({ nativeWeeks: 12, vdotOffset: [[1, 0]] });
  });
  it('is one band with weeks 12…2', () => {
    expect(TABLE_F12).toHaveLength(1);
    expect(TABLE_F12[0].maxKm).toBe(Infinity);
    expect(Object.keys(TABLE_F12[0].weeks).map(Number).sort((a, c) => a - c)).toEqual(range(2, 12));
  });
  it('matches the printed totals wherever a cell is all distance', () => {
    expect(printedTotalMismatches(TABLE_F12)).toEqual([]);
  });
  it('has the approved P fractions', () => {
    expect(range(2, 12).reverse().map((w) => TABLE_F12[0].weeks[w]?.p)).toEqual([.9, .9, .8, 1, .9, .7, 1, .8, .7, .7, .7]);
  });
  it('builds wk 9 Q2 from its printed pieces (D16)', () => {
    expect(TABLE_F12[0].weeks[9]).toMatchObject({ q2: { pieces: [{ z: 'E', mi: 2 }, { z: 'T', mi: 5 }, { z: 'E', min: 5 }, { z: 'T', mi: 4 }, { z: 'E', min: 4 },
      { z: 'T', mi: 3 }, { z: 'E', min: 3 }, { z: 'T', mi: 1 }, { z: 'E', mi: 2 }] } });
  });
  it('reads the km cells: continuous long runs and gradual progressions', () => {
    const w = TABLE_F12[0].weeks;
    expect(w[10]).toMatchObject({ q1: { pieces: [{ z: 'L', km: 32 }] }, q2: { pieces: [{ z: 'E', km: 14 }, { z: 'T', km: 5 }, { z: 'E', mi: 2 }] } });
    expect(w[6]).toMatchObject({ q1: { pieces: [{ z: 'E', km: 10 }, { z: 'T', km: 6 }, { z: 'E', mi: 2 }] } });
    expect(w[7]).toMatchObject({ q1: { pieces: [{ z: 'L', km: 35 }] } });
  });
  it('has the race week: 90, 60, Q2, 50, 40, 20, 30 min; 4 × 1,200 m T with 2 min E between (photo 72, p374)', () => {
    expect(TABLE_F12[0].race.minutes).toEqual({ 7: 90, 6: 60, 4: 50, 3: 40, 2: 20, 1: 30 });
    expect(TABLE_F12[0].race.q2.pieces).toEqual([{ z: 'E', mi: 2 }, { x: 4, rep: { z: 'T', m: 1200 }, rec: { jogMin: 2 } }, { z: 'E', mi: 2 }]);
  });
  it('runs easy between the T reps of weeks 4, 3 and 2, and rests only in weeks 11 and 5 (photos 73 and 72, p373–374)', () => {
    const w = TABLE_F12[0].weeks;
    const t = (x: number, mi: number, rec: object) => ({ x, rep: { z: 'T', mi }, rec });
    expect(w[4]).toMatchObject({ q2: { pieces: expect.arrayContaining([t(3, 1, { jogMin: 1 })]) } });
    expect(w[3]).toMatchObject({ q2: { pieces: [{ z: 'E', mi: 2 }, t(4, 2, { jogMin: 2 }), { z: 'E', mi: 2 }] } });
    expect(w[2]).toMatchObject({
      q1: { pieces: [{ z: 'E', mi: 2 }, t(3, 2, { jogMin: 2 }), { z: 'E', mi: 10 }] },
      q2: { pieces: [{ z: 'E', mi: 2 }, t(3, 2, { jogMin: 2 }), { z: 'E', mi: 2 }] },
    });
    for (const n of [11, 5]) expect(w[n], `week ${n}`).toMatchObject({ q1: { pieces: expect.arrayContaining([t(2, 2, { restMin: 2 })]) } });
  });
  it('week 11 Q2 keeps its 4 × 400 m R after the I part, 13 miles printed (photo 73, p373; owner 2026-12-21)', () => {
    expect(TABLE_F12[0].weeks[11]).toMatchObject({ q2: { mi: 13, pieces: [
      { z: 'E', mi: 2 }, { x: 6, rep: { z: 'I', m: 1000 }, rec: { jogMin: 2 } }, { x: 4, rep: { z: 'R', m: 400 }, rec: { jogMin: 3 } }, { z: 'E', mi: 2 },
    ] } });
  });
});
