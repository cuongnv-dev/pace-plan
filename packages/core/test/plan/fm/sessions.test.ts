import { describe, expect, it } from 'vitest';
import { pacesForVdot } from '../../../src/index';
import { zoneKm } from '../../../src/plan/dates';
import { fmSession, type FmCtx, type FmSession } from '../../../src/plan/fm/sessions';
import { FINAL18_KM, FINAL18_RACE_KM, FINAL18_TIME } from '../../../src/plan/fm/final18Tables';
import { TABLE_2Q, TABLE_4W, TABLE_F12, type Band2Q, type Band2QFull, type Cell } from '../../../src/plan/fm/tables';
import type { Session } from '../../../src/plan/types';

const B = (i: number) => TABLE_2Q[i] as Band2QFull;
const ctx = (weekKm: number): FmCtx => ({ weekKm, paces: pacesForVdot(50), longCapKm: 100 });
/** Metres jogged in `min` minutes at the slow E pace. */
const jogM = (min: number) => Math.floor(((min * 60) / pacesForVdot(50).E.slow) * 1000);
const asSession = (s: FmSession): Session => ({ date: '2027-01-01', kind: 'quality', steps: s.kind === 'easy' ? [] : s.steps });

/** Printed km of a zone in a cell, read from the book's units. */
const printedKm = ({ pieces }: Cell, zone: 'M' | 'T' | 'I' | 'R'): number => {
  const pace = pacesForVdot(50)[zone];
  const km = (v: object): number => {
    const u = v as { mi?: number; km?: number; m?: number; min?: number };
    if (u.mi !== undefined) return Math.round(u.mi * 16.09) / 10;
    if (u.km !== undefined) return Math.round(u.km * 10) / 10;
    return u.m !== undefined ? u.m / 1000 : ((u.min ?? 0) * 60) / pace;
  };
  return pieces.reduce((sum, p) => sum + ('x' in p ? (p.rep.z === zone ? p.x * km(p.rep) : 0) : 'z' in p && p.z === zone ? km(p) : 0), 0);
};

describe('fmSession: printed sessions stand (owner 2026-12-20)', () => {
  const bandCells = (name: string, bands: readonly Band2Q[]) =>
    bands.flatMap((b, i) => [
      ...Object.entries(b.weeks).flatMap(([w, wk]) => ('noQ' in wk ? [] : [[`${name} band ${i + 1} wk ${w} Q1`, wk.q1], [`${name} band ${i + 1} wk ${w} Q2`, wk.q2]] as const)),
      [`${name} band ${i + 1} race Q2`, b.race.q2] as const,
    ]);
  const cells: (readonly [string, Cell])[] = [
    ...bandCells('14.3', TABLE_2Q), ...bandCells('14.4', TABLE_4W), ...bandCells('14.9', TABLE_F12),
    ...Object.entries(FINAL18_KM).flatMap(([w, wk]) => wk.sessions.map((s, i) => [`14.7 wk ${w} #${i + 1}`, s.cell] as const)),
    ['14.7 race Q2', FINAL18_RACE_KM.q2],
  ];
  it('every cell of Tables 14.3, 14.4, 14.7 and 14.9 keeps its M, T, I and R km, whatever the week km', () => {
    const wrong: string[] = [];
    for (const weekKm of [20, 400])
      for (const [label, cell] of cells) {
        const s = asSession(fmSession(cell, ctx(weekKm)));
        for (const z of ['M', 'T', 'I', 'R'] as const)
          if (Math.abs(zoneKm(s, z) - printedKm(cell, z)) > 0.02) wrong.push(`${label} at ${weekKm} km: ${z} ${zoneKm(s, z)} printed ${printedKm(cell, z)}`);
      }
    expect(cells.length).toBeGreaterThan(400);
    expect(wrong).toEqual([]);
  });
  it('Final 12 wk 6 Q2: 5 + 4 + 3 + 2 + 1 miles of T, with 5, 4, 3 and 2 min of E between them', () => {
    const wk = TABLE_F12[0].weeks[6];
    const s = fmSession(wk && 'q2' in wk ? wk.q2 : { pieces: [] }, ctx(100));
    expect(s.kind !== 'easy' && s.steps.map((x) => [x.zone, x.durationS ? `${x.durationS / 60} min` : x.distanceM])).toEqual([
      ['E', 3200], ['T', 8000], ['E', '5 min'], ['T', 6400], ['E', '4 min'], ['T', 4800], ['E', '3 min'], ['T', 3200], ['E', '2 min'], ['T', 1600], ['E', 3200],
    ]);
  });
});

describe('fmSession', () => {
  it('converts miles: band 1 wk 18 Q1 at a big week keeps its shape', () => {
    const s = fmSession(B(0).weeks[18].q1, ctx(120));
    expect(s).toMatchObject({ kind: 'quality' });
    expect(s.kind !== 'easy' && s.steps.map((x) => [x.zone, x.distanceM])).toEqual([['E', 4800], ['M', 6400], ['T', 1600], ['M', 1600], ['E', 3200]]);
  });
  it('keeps a printed continuous T whole, however long it takes, with its printed rest (owner 2026-12-20)', () => {
    const E2 = { z: 'E', mi: 2 } as const;
    const T4 = { z: 'T', mi: 4 } as const;
    // 6.4 km at VDOT 35 is 36 min of T.
    const s = fmSession({ pieces: [E2, T4, { rest: 4 }, T4, E2] }, { ...ctx(400), paces: pacesForVdot(35) });
    expect(s.kind !== 'easy' && s.steps.filter((x) => x.zone === 'T')).toEqual([
      { zone: 'T', distanceM: 6400, recoveryS: 240, recovery: 'rest' },
      { zone: 'T', distanceM: 6400 },
    ]);
  });
  it('a timed E piece holds its metres at the slow E pace, not km rounded up to 0.5', () => {
    const paces = { ...pacesForVdot(50), E: { fast: 300, slow: 330 } };
    const s = fmSession({ pieces: [{ z: 'T', mi: 1 }, { z: 'E', min: 3 }, { z: 'T', mi: 1 }] }, { ...ctx(100), paces });
    expect(s.kind !== 'easy' && s.steps[1]).toEqual({ zone: 'E', durationS: 180, distanceM: 545 });
  });
  it('limits a long cell by both km and minutes', () => {
    const p = pacesForVdot(50);
    expect(fmSession({ pieces: [{ z: 'L', km: 32, maxMin: 150 }] }, ctx(120))).toEqual({ kind: 'long', steps: [{ zone: 'E', distanceM: Math.floor((2 * 150 * 60) / p.E.slow) * 500 }] });
  });
  it('keeps an M-only cell a quality session', () => {
    expect(fmSession({ pieces: [{ z: 'E', mi: 2 }, { z: 'M', mi: 6 }, { z: 'E', mi: 1 }] }, ctx(60))).toMatchObject({ kind: 'quality' });
  });
  it('makes continuous E cells long runs, cut to the long-run cap', () => {
    expect(fmSession({ pieces: [{ z: 'L', maxMin: 110 }] }, { ...ctx(80), longCapKm: 18 })).toEqual({ kind: 'long', steps: [{ zone: 'E', distanceM: 18000 }] });
  });
  it('keeps the optional flag', () => {
    expect(fmSession(B(1).weeks[17].q1, ctx(80))).toMatchObject({ optional: true });
  });
  it('maps rests and jogs: standing rest and jog minutes -> recoveryS (a jog with its metres), jog metres -> recoveryM', () => {
    const s = fmSession({ pieces: [{ z: 'E', mi: 1 }, { z: 'T', mi: 2 }, { rest: 2 }, { x: 4, rep: { z: 'R', m: 400 }, rec: { jogM: 400 } }, { x: 3, rep: { z: 'I', m: 1000 }, rec: { jogMin: 2 } }, { z: 'E', min: 10 }] }, ctx(100));
    expect(s.kind !== 'easy' && s.steps).toEqual([
      { zone: 'E', distanceM: 1600 },
      { zone: 'T', distanceM: 3200, recoveryS: 120, recovery: 'rest' },
      { zone: 'R', distanceM: 400, repeat: 4, recoveryM: 400 },
      { zone: 'I', distanceM: 1000, repeat: 3, recoveryS: 120, recoveryM: jogM(2), recovery: 'jog' },
      { zone: 'E', durationS: 600, distanceM: expect.any(Number) },
    ]);
  });
  it('takes km pieces: 14 E + 5 km T + 2 mi E', () => {
    const s = fmSession({ pieces: [{ z: 'E', km: 14 }, { z: 'T', km: 5 }, { z: 'E', mi: 2 }] }, ctx(100));
    expect(s).toEqual({ kind: 'quality', steps: [{ zone: 'E', distanceM: 14000 }, { zone: 'T', distanceM: 5000 }, { zone: 'E', distanceM: 3200 }] });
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

describe('fmSession: T reps with no printed rest', () => {
  it('rest at least 1 min, also when a rep takes under 5 min (VDOT 80)', () => {
    const s = fmSession({ pieces: [{ x: 3, rep: { z: 'T', mi: 1 } }] }, { paces: pacesForVdot(80), longCapKm: 0 });
    expect(s.kind === 'quality' && s.steps).toEqual([{ zone: 'T', distanceM: 1600, repeat: 3, recoveryS: 60, recovery: 'rest' }]);
  });
});

describe('fmSession: time cells (Table 14.8)', () => {
  const p = pacesForVdot(50);
  const at = (z: 'M' | 'T' | 'I' | 'R', min: number) => Math.floor(((min * 60) / p[z]) * 1000);
  it('TIR 15-10-5: 10 E, 3 × 5 min T (1 min rest), 5 × 2 min I (2 jog), 5 × 1 min R (2 jog), 10 E; at any week km', () => {
    const s = fmSession(FINAL18_TIME[1]?.sessions[1]?.cell ?? { pieces: [] }, ctx(20));
    const e = { zone: 'E', durationS: 600, distanceM: jogM(10) };
    expect(s.kind !== 'easy' && s.steps).toEqual([
      e,
      { zone: 'T', durationS: 300, distanceM: at('T', 5), repeat: 3, recoveryS: 60, recovery: 'rest' },
      { zone: 'I', durationS: 120, distanceM: at('I', 2), repeat: 5, recoveryS: 120, recoveryM: jogM(2), recovery: 'jog' },
      { zone: 'R', durationS: 60, distanceM: at('R', 1), repeat: 5, recoveryS: 120, recoveryM: jogM(2), recovery: 'jog' },
      e,
    ]);
  });
  it('T 20-20-15-12-6: blocks of equal length grouped, 2 min rest', () => {
    const s = fmSession(FINAL18_TIME[14]?.sessions[0]?.cell ?? { pieces: [] }, ctx(400));
    expect(s.kind !== 'easy' && s.steps.filter((x) => x.zone === 'T').map((x) => [x.durationS, x.repeat, x.recoveryS])).toEqual([
      [1200, 2, 120], [900, undefined, 120], [720, undefined, 120], [360, undefined, 120],
    ]);
  });
  it('M by minutes at M pace', () => {
    const s = fmSession({ pieces: [{ z: 'M', min: 80 }] }, ctx(20));
    expect(s.kind !== 'easy' && s.steps).toEqual([{ zone: 'M', durationS: 4800, distanceM: at('M', 80) }]);
  });
  it('L by minutes: a long run of those minutes at E slow, cut to the long-run cap', () => {
    expect(fmSession({ pieces: [{ z: 'L', min: 150 }] }, { ...ctx(80), longCapKm: 20 })).toEqual({ kind: 'long', steps: [{ zone: 'E', distanceM: 20000 }] });
  });
});
