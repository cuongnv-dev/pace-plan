import { describe, expect, it } from 'vitest';
import { pacesForVdot } from '../../../src/index';
import { zoneKm } from '../../../src/plan/dates';
import { KM_EPS, kmForMinutes } from '../../../src/plan/limits';
import { fmSession, type FmCtx, type FmSession } from '../../../src/plan/fm/sessions';
import { FINAL18_TIME } from '../../../src/plan/fm/final18Tables';
import { TABLE_2Q, TABLE_4W, type Band2Q, type Band2QFull } from '../../../src/plan/fm/tables';
import type { Session } from '../../../src/plan/types';

const B = (i: number) => TABLE_2Q[i] as Band2QFull;
const ctx = (weekKm: number): FmCtx => ({ weekKm, paces: pacesForVdot(50), longCapKm: 100 });
const asSession = (s: FmSession): Session => ({ date: '2027-01-01', kind: 'quality', steps: s.kind === 'easy' ? [] : s.steps });

describe('fmSession', () => {
  it('converts miles: band 1 wk 18 Q1 at a big week keeps its shape', () => {
    const s = fmSession(B(0).weeks[18].q1, ctx(120));
    expect(s).toMatchObject({ kind: 'quality' });
    expect(s.kind !== 'easy' && s.steps.map((x) => [x.zone, x.distanceM])).toEqual([['E', 4800], ['M', 6400], ['T', 1600], ['M', 1600], ['E', 3200]]);
  });
  it('cuts M from the end of the cell to the M cap (30% of 20 km = 6 km): 4M + 1M -> 6.0 km M', () => {
    const s = asSession(fmSession(B(0).weeks[18].q1, ctx(20)));
    expect(s.steps.filter((x) => x.zone === 'M').map((x) => x.distanceM)).toEqual([6000]);
    expect(zoneKm(s, 'T')).toBe(0); // T cap 2 km < T floor 3 -> removed
  });
  it('splits a continuous T over 20 min into equal reps, 1 min rest per 5 min (D13)', () => {
    const s = fmSession({ pieces: [{ z: 'E', mi: 2 }, { z: 'T', mi: 4 }, { z: 'E', mi: 1 }] }, ctx(400));
    const t = s.kind !== 'easy' ? s.steps.find((x) => x.zone === 'T') : undefined;
    expect(t).toMatchObject({ distanceM: 3200, repeat: 2, recoveryS: 120 });
  });
  it('splits a T that does not divide evenly into reps of whole 100 m, rest from the rounded rep', () => {
    const s = fmSession({ pieces: [{ z: 'E', mi: 1 }, { z: 'T', mi: 6.2 }, { z: 'E', mi: 1 }] }, ctx(400));
    const t = s.kind !== 'easy' ? s.steps.find((x) => x.zone === 'T') : undefined;
    const p = pacesForVdot(50);
    expect(t).toMatchObject({ distanceM: 3300, repeat: 3, recoveryS: Math.floor((3.3 * p.T) / 60 / 5) * 60 });
    expect((t?.distanceM ?? 1) % 100).toBe(0);
  });
  it('splits a rep group cut to one rep when that rep is over 20 min', () => {
    const s = fmSession({ pieces: [{ z: 'E', mi: 2 }, { x: 2, rep: { z: 'T', mi: 3 }, rec: { restMin: 3 } }, { z: 'E', mi: 2 }] }, { ...ctx(60), paces: pacesForVdot(45) });
    const t = s.kind !== 'easy' ? s.steps.filter((x) => x.zone === 'T') : [];
    expect(t).toMatchObject([{ distanceM: 2400, repeat: 2, recovery: 'rest' }]); // was 1 × 4800 m, 22.6 min
  });
  it('limits a long cell by both km and minutes', () => {
    const p = pacesForVdot(50);
    expect(fmSession({ pieces: [{ z: 'L', km: 32, maxMin: 150 }] }, ctx(120))).toEqual({ kind: 'long', steps: [{ zone: 'E', distanceM: Math.min(32, kmForMinutes(150, p.E.slow)) * 1000 }] });
  });
  it('keeps an M-only cell a quality session', () => {
    expect(fmSession({ pieces: [{ z: 'E', mi: 2 }, { z: 'M', mi: 6 }, { z: 'E', mi: 1 }] }, ctx(60))).toMatchObject({ kind: 'quality' });
  });
  it('halves I and R in an I + R cell (DANIELS p354): band 2 wk 17 Q2 at 80 km', () => {
    const s = asSession(fmSession(B(1).weeks[17].q2, ctx(80)));
    const p = pacesForVdot(50);
    const iRep = Math.floor((180 / p.I) * 1000) / 1000;
    expect(zoneKm(s, 'I')).toBeCloseTo(Math.min(5, Math.floor(3.2 / iRep)) * iRep, 3);
    expect(zoneKm(s, 'R')).toBeLessThanOrEqual(2 + KM_EPS);
  });
  it('turns a cell with no fast piece left into an E + strides day', () => {
    expect(fmSession({ pieces: [{ z: 'E', mi: 2 }, { x: 2, rep: { z: 'T', mi: 1 }, rec: { restMin: 1 } }, { z: 'E', mi: 2 }] }, ctx(20))).toEqual({ kind: 'easy' });
  });
  it('makes continuous E cells long runs, capped by the week long-run cap', () => {
    expect(fmSession({ pieces: [{ z: 'L', maxMin: 110 }] }, { ...ctx(80), longCapKm: 18 })).toEqual({ kind: 'long', steps: [{ zone: 'E', distanceM: 18000 }] });
  });
  it('keeps the optional flag', () => {
    expect(fmSession(B(1).weeks[17].q1, ctx(80))).toMatchObject({ optional: true });
  });
  it('maps rests and jogs: standing rest and jog minutes -> recoveryS, jog metres -> recoveryM', () => {
    const s = fmSession({ pieces: [{ z: 'E', mi: 1 }, { z: 'T', mi: 2 }, { rest: 2 }, { x: 4, rep: { z: 'R', m: 400 }, rec: { jogM: 400 } }, { x: 3, rep: { z: 'I', m: 1000 }, rec: { jogMin: 2 } }, { z: 'E', min: 10 }] }, ctx(100));
    expect(s.kind !== 'easy' && s.steps).toEqual([
      { zone: 'E', distanceM: 1600 },
      { zone: 'T', distanceM: 3200, recoveryS: 120, recovery: 'rest' },
      { zone: 'R', distanceM: 400, repeat: 4, recoveryM: 400 },
      { zone: 'I', distanceM: 1000, repeat: 2, recoveryS: 120, recovery: 'jog' }, // T + I + R: a third each, I cap 8 / 3 = 2.67 km
      { zone: 'E', durationS: 600, distanceM: expect.any(Number) },
    ]);
  });
  it('takes km pieces: 14 E + 5 km T (split per D13) + 2 mi E', () => {
    const p = pacesForVdot(50);
    const s = fmSession({ pieces: [{ z: 'E', km: 14 }, { z: 'T', km: 5 }, { z: 'E', mi: 2 }] }, ctx(100));
    expect(s.kind).toBe('quality');
    const steps = s.kind !== 'easy' ? s.steps : [];
    expect(steps.map((x) => [x.zone, x.distanceM, x.repeat])).toEqual([['E', 14000, undefined], ['T', 2500, 2], ['E', 3200, undefined]]);
    expect(steps[1]?.recoveryS).toBe(Math.floor((2.5 * p.T) / 60 / 5) * 60);
  });
  it('takes a T rep in km', () => {
    const s = fmSession({ pieces: [{ x: 4, rep: { z: 'T', km: 1.2 }, rec: { restMin: 2 } }] }, ctx(100));
    expect(s.kind !== 'easy' && s.steps[0]).toMatchObject({ zone: 'T', distanceM: 1200, repeat: 4, recoveryS: 120 });
  });
  it('rounds km pieces and km reps to 100 m like miles', () => {
    const s = fmSession({ pieces: [{ z: 'E', km: 1.25 }, { x: 2, rep: { z: 'T', km: 1.24 } }] }, ctx(100));
    expect(s.kind !== 'easy' && s.steps.map((x) => x.distanceM)).toEqual([1300, 1200]);
  });
});

describe('fmSession: a standing rest after a rep group', () => {
  const cell = (band: number, wk: number, q: 'q1' | 'q2') => {
    const w = (TABLE_4W[band] as Band2Q).weeks[wk];
    if (!w || 'noQ' in w) throw new Error('no cell');
    return w[q];
  };
  const steps = (s: FmSession) => (s.kind === 'easy' ? [] : s.steps);
  it('band 2 wk 13 Q2: 1T reps keep 60 s between reps, 180 s only after the last', () => {
    const t = steps(fmSession(cell(1, 13, 'q2'), ctx(400))).filter((st) => st.zone === 'T');
    expect(t).toEqual([
      { zone: 'T', distanceM: 1600, repeat: 2, recoveryS: 60, recovery: 'rest' },
      { zone: 'T', distanceM: 1600, recoveryS: 180, recovery: 'rest' },
    ]);
  });
  it('band 2 wk 17 Q2: T reps with no printed rest get 1 min per 5 min of rep, 180 s after the last', () => {
    const t = steps(fmSession(cell(1, 17, 'q2'), ctx(400))).filter((st) => st.zone === 'T');
    const rest = Math.floor((1.6 * pacesForVdot(50).T) / 60 / 5) * 60;
    expect(rest).toBeGreaterThan(0);
    expect(t).toEqual([
      { zone: 'T', distanceM: 1600, repeat: 2, recoveryS: rest, recovery: 'rest' },
      { zone: 'T', distanceM: 1600, recoveryS: 180, recovery: 'rest' },
    ]);
  });
});

describe('fmSession: time cells (Table 14.8)', () => {
  const p = pacesForVdot(50);
  const at = (z: 'M' | 'T' | 'I' | 'R', min: number) => Math.floor(((min * 60) / p[z]) * 1000);
  it('TIR 15-10-5: 10 E, 3 × 5 min T (1 min rest), 5 × 2 min I (2 jog), 5 × 1 min R (2 jog), 10 E; no zone caps', () => {
    const s = fmSession(FINAL18_TIME[1]?.sessions[1]?.cell ?? { pieces: [] }, { ...ctx(20), byTime: true });
    const e = { zone: 'E', durationS: 600, distanceM: kmForMinutes(10, p.E.slow) * 1000 };
    expect(s.kind !== 'easy' && s.steps).toEqual([
      e,
      { zone: 'T', durationS: 300, distanceM: at('T', 5), repeat: 3, recoveryS: 60, recovery: 'rest' },
      { zone: 'I', durationS: 120, distanceM: at('I', 2), repeat: 5, recoveryS: 120, recovery: 'jog' },
      { zone: 'R', durationS: 60, distanceM: at('R', 1), repeat: 5, recoveryS: 120, recovery: 'jog' },
      e,
    ]);
  });
  it('T 20-20-15-12-6: blocks of equal length grouped, 2 min rest', () => {
    const s = fmSession(FINAL18_TIME[14]?.sessions[0]?.cell ?? { pieces: [] }, { ...ctx(400), byTime: true });
    expect(s.kind !== 'easy' && s.steps.filter((x) => x.zone === 'T').map((x) => [x.durationS, x.repeat, x.recoveryS])).toEqual([
      [1200, 2, 120], [900, undefined, 120], [720, undefined, 120], [360, undefined, 120],
    ]);
  });
  it('M by minutes at M pace', () => {
    const s = fmSession({ pieces: [{ z: 'M', min: 80 }] }, { ...ctx(20), byTime: true });
    expect(s.kind !== 'easy' && s.steps).toEqual([{ zone: 'M', durationS: 4800, distanceM: at('M', 80) }]);
  });
  it('L by minutes: a long run of those minutes at E slow, cut to the long-run cap', () => {
    expect(fmSession({ pieces: [{ z: 'L', min: 150 }] }, { ...ctx(80), longCapKm: 20 })).toEqual({ kind: 'long', steps: [{ zone: 'E', distanceM: 20000 }] });
  });
});
