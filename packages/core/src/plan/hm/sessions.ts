import type { ZonePaces } from '../../paces';
import { HM_SESSIONS as HM, QUALITY_LIMITS, SESSION_TEMPLATES as TPL, WARMUP_MINUTES } from '../../rules';
import { raceTimeForVdot } from '../../vdot';
import { floorTo, kmForMinutes, minEasyRunKm, timedRecovery, zoneLimitKm } from '../limits';
import { wrapQ } from '../templates';
import type { Step } from '../types';

/** Session codes of the HM week pattern, one per book cell (Plan 2d-b; HM_WEEKS). */
export type HmCode =
  | 'L' | 'L90' | 'L22' | 'M' | 'M60' | 'Rset' | 'R200' | 'R400' | 'TR1' | 'T3200R' | 'T56R' | 'RTR'
  | 'H2' | 'H3' | 'H4' | 'H5' | 'I1000' | 'T1600' | 'T3200' | 'T1600R' | 'T20R6' | 'T20R4'
  | 'MTM' | 'TET' | 'ET' | 'EMT' | 'TIR' | 'T5' | 'T10' | 'E90' | 'T1600x3';
/** `longCapKm`: this week's long-run cap, computed by the generator. `printed`: the cells that print their amounts run uncut. */
export type HmCtx = { weekKm: number; paces: ZonePaces; vdot: number; longCapKm: number; printed: boolean };
/** `easy`: the day becomes an E + strides run sized by the week's E fill (no warm-up, owner 2026-12-14). */
export type HmSession = { kind: 'long' | 'quality'; steps: Step[] } | { kind: 'easy' };

const EASY: HmSession = { kind: 'easy' };
const E = (km: number): Step => ({ zone: 'E', distanceM: Math.round(km * 1000) });
const kmIn = (minutes: number, pace: number) => (minutes * 60) / pace;
const floor = QUALITY_LIMITS.floorKm;
/** Floors of a part inside a combo (owner 2026-12-14). */
const cf = HM.combo.floorKm;
const repKm = (st: Step) => ((st.distanceM ?? 0) * (st.repeat ?? 1)) / 1000;

/** T in reps of at most `repMaxS`, 1 min rest. Rep distance rounds down so caps hold. */
const tByTime = (km: number, tPace: number, repMaxS: number): Step => {
  const count = Math.ceil((km * tPace) / repMaxS - 1e-9);
  const repS = Math.floor((km * tPace) / count);
  return { zone: 'T', durationS: repS, distanceM: Math.floor((repS / tPace) * 1000), repeat: count, recoveryS: TPL.T.restS, recovery: 'rest' };
};
/** `n` reps of `repM` (Infinity: as many as `capKm` holds), at most `capKm`; `null` under `minKm`. */
const reps = (zone: 'T' | 'I' | 'R', repM: number, n: number, capKm: number, minKm: number, rec: Partial<Step>): Step | null => {
  const k = Math.min(n, Math.floor((capKm * 1000) / repM + 1e-9));
  return k < 1 || (k * repM) / 1000 < minKm - 1e-9 ? null : { zone, distanceM: repM, repeat: k, ...rec };
};
/** Reps by time: `n` reps of `repS` at the zone's pace, at most `capKm`; ch.13 jogs between I reps and rests between T reps. */
const timeReps = (zone: 'T' | 'I', repS: number, n: number, paces: ZonePaces, capKm: number, minKm: number, recoveryS: number): Step | null => {
  const distanceM = Math.floor((repS / paces[zone]) * 1000);
  const s = reps(zone, distanceM, n, capKm, minKm, timedRecovery(zone === 'I' ? 'jog' : 'rest', recoveryS, paces.E.slow));
  return s && { ...s, durationS: repS };
};
const r200 = (n: number, capKm: number) => reps('R', HM.combo.rRepM, n, capKm, cf.R, { recoveryM: HM.combo.rRepM });
const tFull = (minutes: number, tPace: number): Step => ({ zone: 'T', durationS: minutes * 60, distanceM: Math.floor(((minutes * 60) / tPace) * 1000) });
/** Continuous T of `minutes`, or less to fit `capKm` (0.5 km steps); `null` under `minKm`. */
const tFor = (minutes: number, tPace: number, capKm: number, minKm: number): Step | null => {
  const full = tFull(minutes, tPace);
  if (repKm(full) <= capKm) return full;
  const km = floorTo(capKm, TPL.T.continuousRoundKm);
  return km < minKm ? null : { zone: 'T', distanceM: km * 1000 };
};
/** Printed T reps [rep s, count, rest s], the last reps dropped until they fit `capKm`. */
const printedT = (list: readonly (readonly [number, number, number])[], tPace: number, capKm: number): Step[] => {
  const flat = list.flatMap(([s, n, rest]) => Array.from({ length: n }, () => [s, rest] as const));
  while (flat.reduce((a, [s]) => a + Math.floor((s / tPace) * 1000) / 1000, 0) > capKm + 1e-9) flat.pop();
  return list
    .map(([s, , rest]): Step => ({ zone: 'T', durationS: s, distanceM: Math.floor((s / tPace) * 1000), repeat: flat.filter(([x]) => x === s).length, recoveryS: rest, recovery: 'rest' }))
    .filter((st) => (st.repeat ?? 0) > 0);
};
const q = (main: (Step | null)[], paces: ZonePaces): HmSession => {
  const parts = main.filter((s): s is Step => s !== null);
  return parts.length ? { kind: 'quality', steps: wrapQ(parts, paces) } : EASY;
};
/** A cell with T and R (or I) parts needs its T part: without it the day is E + strides. */
const tq = (t: Step | null, before: (Step | null)[], after: (Step | null)[], paces: ZonePaces): HmSession => (t ? q([...before, t, ...after], paces) : EASY);
const plainLong = (km: number): HmSession => ({ kind: 'long', steps: [E(floorTo(km, 0.5))] });

/** One HM session: the book cell's shape, as printed or sized by this week's limits (spec 7.3; HM_SESSIONS). */
export const hmSession = (code: HmCode, { weekKm, paces, vdot, longCapKm, printed }: HmCtx): HmSession => {
  const asPrinted = printed && (HM.printedCodes as readonly HmCode[]).includes(code);
  const cap = (zone: 'M' | 'T' | 'I' | 'R') => (asPrinted ? Infinity : zoneLimitKm(zone, weekKm, paces[zone]));
  const eSlow = paces.E.slow;
  const mStep = (km: number): Step => ({ zone: 'M', distanceM: Math.round(km * 1000) });
  // "1600 T w/ 1 min rest" before the R reps (wk 7, 10, 12; p303–305).
  const t1600 = () => reps('T', 1600, 1, cap('T'), cf.T, { recoveryS: HM.t.rep1600RestS, recovery: 'rest' });
  // "Repeated" T reps beside R reps: at least 6 km (p303).
  const repeatedT = (repM: number, restS: number) =>
    reps('T', repM, Math.ceil((HM.t.repeatMinKm * 1000) / repM), cap('T'), cf.T, { recoveryS: restS, recovery: 'rest' });
  switch (code) {
    case 'L':
      return plainLong(longCapKm);
    case 'L90':
      return plainLong(Math.min(longCapKm, kmIn(HM.l90.minutes, eSlow)));
    case 'L22':
      // Never under the 30-min minimum (p83): E runs are capped by the week's long run, so a shorter one would drop them all.
      return plainLong(Math.min(longCapKm, Math.max(minEasyRunKm(eSlow), HM.lastLong.share * weekKm), kmIn(HM.lastLong.maxMinutes, eSlow)));
    case 'E90':
      return plainLong(Math.min(asPrinted ? Infinity : longCapKm, kmIn(HM.e90.minutes, eSlow)));
    case 'M':
    case 'M60': {
      const km = floorTo(code === 'M' ? Math.min(HM.mDay.share * weekKm, cap('M')) : Math.min(kmIn(HM.m60.minutes, paces.M), cap('M')), 0.5);
      return km < HM.mDay.minKm ? EASY : q([mStep(km)], paces);
    }
    case 'Rset': {
      const sets = Math.floor((cap('R') * 1000) / HM.rSet.setM + 1e-9);
      if ((sets * HM.rSet.setM) / 1000 < floor.R) return EASY;
      const set: Step[] = [{ zone: 'R', distanceM: 200, repeat: 2, recoveryM: 200 }, E(0.4), { zone: 'R', distanceM: 400 }, E(0.2)];
      return q(Array.from({ length: sets }, () => set).flat(), paces);
    }
    case 'R200':
    case 'R400': {
      const m = code === 'R200' ? 200 : 400;
      return q([reps('R', m, Infinity, cap('R'), floor.R, { recoveryM: m })], paces);
    }
    case 'TR1':
      return tq(t1600(), [], [r200(HM.combo.rReps.short, cap('R'))], paces);
    case 'T3200R':
      return tq(repeatedT(3200, HM.t.rep3200RestS), [], [r200(HM.combo.rReps.short, cap('R'))], paces);
    case 'T1600R':
      return tq(repeatedT(1600, HM.t.rep1600RestS), [], [r200(HM.combo.rReps.short, cap('R'))], paces);
    case 'T56R': {
      const { min, max } = HM.t.t56Km;
      const km = floorTo(Math.min(max, cap('T'), Math.max(asPrinted ? min : 0, kmIn(HM.t.cruiseMinutes, paces.T))), TPL.T.continuousRoundKm);
      return tq(km >= cf.T ? { zone: 'T', distanceM: km * 1000 } : null, [], [r200(HM.combo.rReps.short, cap('R'))], paces);
    }
    case 'RTR': {
      const half = cap('R') / 2;
      return tq(t1600(), [r200(HM.combo.rReps.short, half)], [r200(HM.combo.rReps.short, half)], paces);
    }
    case 'H2':
    case 'H3':
    case 'H4':
    case 'H5': {
      const [repS, jogS] = HM.h.repJogS[code];
      const fiveKPace = raceTimeForVdot(5000, vdot) / 5;
      const totalS = fiveKPace * Math.min(HM.h.maxKm, HM.h.share * weekKm);
      // Also within the I cap by distance: I pace is faster than 5K pace, so the time rule alone can pass it.
      const n = Math.min(Math.floor(totalS / repS), Math.floor((cap('I') * paces.I) / repS));
      return q([timeReps('I', repS, n, paces, Infinity, floor.I, jogS)], paces);
    }
    case 'I1000':
      return q([reps('I', HM.i1000.repM, Infinity, cap('I'), floor.I, timedRecovery('jog', HM.i1000.jogS, eSlow))], paces);
    case 'T1600':
      return q([reps('T', 1600, Infinity, cap('T'), floor.T, { recoveryS: HM.t.rep1600RestS, recovery: 'rest' })], paces);
    case 'T3200':
      return q([reps('T', 3200, Infinity, cap('T'), floor.T, { recoveryS: HM.t.rep3200RestS, recovery: 'rest' })], paces);
    case 'T20R6':
    case 'T20R4':
      return tq(tFor(HM.t.cruiseMinutes, paces.T, cap('T'), cf.T), [], [r200(code === 'T20R6' ? HM.combo.rReps.long : HM.combo.rReps.short, cap('R'))], paces);
    case 'TIR': {
      const t = HM.tir;
      return tq(timeReps('T', t.tRepS, t.reps, paces, cap('T'), cf.T, t.tRestS), [], [
        timeReps('I', t.iRepS, t.reps, paces, cap('I'), cf.I, t.iJogS),
        reps('R', t.rRepM, t.reps, cap('R'), cf.R, { recoveryM: t.rRepM }),
      ], paces);
    }
    case 'TET': {
      // Two blocks, as printed or of half the T cap each; the floor applies to the session's whole T.
      const half = asPrinted ? timeReps('T', HM.tet.repMaxS, HM.tet.reps, paces, Infinity, 0, TPL.T.restS) : cap('T') < floor.T ? null : tByTime(cap('T') / 2, paces.T, HM.tet.repMaxS);
      return half ? q([half, E(floorTo(kmIn(HM.tet.eMinutes, eSlow), 0.5)), half], paces) : EASY;
    }
    case 'ET': {
      const parts = printedT(HM.et.tMinutes.map((m) => [m * 60, 1, 0] as const), paces.T, cap('T'));
      if (parts.reduce((a, st) => a + repKm(st), 0) < floor.T) return EASY;
      const between = E(kmForMinutes(HM.et.eBetweenMinutes, eSlow));
      const t = parts.flatMap((st, i): Step[] => [...(i ? [between] : []), { zone: 'T', durationS: st.durationS, distanceM: st.distanceM }]);
      return { kind: 'quality', steps: [E(floorTo(kmIn(HM.et.eMinutes, eSlow), 0.5)), ...t, E(kmForMinutes(WARMUP_MINUTES, eSlow))] };
    }
    case 'T5':
      // The floor is on the cap, as for every size cut by it (spec 7.3): whole reps may hold a little less.
      return cap('T') < floor.T ? EASY : q([timeReps('T', HM.t5.repS, Infinity, paces, cap('T'), 0, TPL.T.restS)], paces);
    case 'T10': {
      const parts = printedT(HM.t10.reps, paces.T, cap('T'));
      return parts.reduce((a, st) => a + repKm(st), 0) < floor.T ? EASY : q(parts, paces);
    }
    case 'T1600x3': {
      const n = Math.min(HM.raceT.reps, Math.floor((cap('T') * 1000) / HM.raceT.repM));
      if ((n * HM.raceT.repM) / 1000 < floor.T) return EASY;
      return q([{ zone: 'T', distanceM: HM.raceT.repM, repeat: n, recoveryS: HM.raceT.restS, recovery: 'rest' }], paces);
    }
    case 'MTM': {
      const e = kmForMinutes(HM.mtm.eMinutes, eSlow);
      const tS = HM.mtm.tMinutes * 60;
      const tM = Math.floor((tS / paces.T) * 1000);
      const m = asPrinted
        ? 2 * floorTo(kmIn(HM.mtm.mMinutes / 2, paces.M), 0.5)
        : floorTo(Math.min(cap('M'), kmIn(HM.mtm.mMinutes, paces.M), longCapKm - e - tM / 1000), 0.5);
      if (m < HM.mDay.minKm) return plainLong(longCapKm);
      return { kind: 'long', steps: [E(e), mStep(m / 2), { zone: 'T', durationS: tS, distanceM: tM }, mStep(m / 2)] };
    }
    case 'EMT': {
      if (asPrinted) {
        const [e, m] = [floorTo(kmIn(HM.emt.eMinutes, eSlow), 0.5), floorTo(kmIn(HM.emt.mMinutes, paces.M), 0.5)];
        return { kind: 'long', steps: [E(e), mStep(m), tFull(HM.emt.tMinutes, paces.T)] };
      }
      const minE = kmForMinutes(WARMUP_MINUTES, eSlow);
      const t = floorTo(Math.min(kmIn(HM.emt.tMinutes, paces.T), cap('T') * HM.combo.tShare), TPL.T.continuousRoundKm);
      const tKm = t >= floor.T ? t : 0;
      const m = floorTo(Math.min(kmIn(HM.emt.mMinutes, paces.M), cap('M'), longCapKm - minE - tKm), 0.5);
      if (m < HM.mDay.minKm) return plainLong(longCapKm);
      const e = floorTo(Math.min(kmIn(HM.emt.eMinutes, eSlow), longCapKm - m - tKm), 0.5);
      const steps: Step[] = [E(e), mStep(m)];
      if (tKm) steps.push({ zone: 'T', distanceM: tKm * 1000 });
      return { kind: 'long', steps };
    }
  }
};
