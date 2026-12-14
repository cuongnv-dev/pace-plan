import type { ZonePaces } from '../../paces';
import { HM_SESSIONS as HM, QUALITY_LIMITS, SESSION_TEMPLATES as TPL, WARMUP_MINUTES } from '../../rules';
import { raceTimeForVdot } from '../../vdot';
import { sessionKm } from '../dates';
import { floorTo, kmForMinutes, repLengthM, zoneLimitKm } from '../limits';
import { qualitySession, wrapQ } from '../templates';
import type { Step } from '../types';

/** Session codes of the HM week pattern (Plan 2d Task 4). */
export type HmCode =
  | 'L' | 'L22' | 'M' | 'M60' | 'R' | 'TR' | 'T' | 'TcR' | 'H' | 'I'
  | 'MTM' | 'TET' | 'ET' | 'EMT' | 'TIR' | 'T5' | 'T10' | 'E90' | 'T1600x3';
/** `longCapKm`: this week's long-run cap, computed by the generator. */
export type HmCtx = { weekKm: number; paces: ZonePaces; vdot: number; longCapKm: number };
/** `easy`: the day becomes an E + strides run sized by the week's E fill (no warm-up, owner 2026-12-14). */
export type HmSession = { kind: 'long' | 'quality'; steps: Step[] } | { kind: 'easy' };

const EASY: HmSession = { kind: 'easy' };
const E = (km: number): Step => ({ zone: 'E', distanceM: Math.round(km * 1000) });
const kmIn = (minutes: number, pace: number) => (minutes * 60) / pace;
const floor = QUALITY_LIMITS.floorKm;
/** Floors of a part inside a TR, TcR or TIR combo (owner 2026-12-14). */
const cf = HM.combo.floorKm;

/** T in reps of at most `repMaxS`, 1 min rest; `null` below the T floor. Rep distance rounds down so caps hold. */
const tByTime = (km: number, tPace: number, repMaxS: number, minKm: number = floor.T): Step | null => {
  if (km < minKm) return null;
  const count = Math.ceil((km * tPace) / repMaxS - 1e-9);
  const repS = Math.floor((km * tPace) / count);
  return { zone: 'T', durationS: repS, distanceM: Math.floor((repS / tPace) * 1000), repeat: count, recoveryS: TPL.T.restS };
};
/** T as `qualitySession` shapes it: continuous up to 20 min, else 1600 m cruise reps; `null` below the T floor. */
const tRun = (km: number, paces: ZonePaces, minKm: number = floor.T): Step | null => (km < minKm ? null : (qualitySession('T', km, paces)[1] ?? null));
const rReps = (km: number, repM: number, minKm: number = floor.R): Step | null =>
  km < minKm ? null : { zone: 'R', distanceM: repM, repeat: Math.floor((km * 1000) / repM), recoveryM: repM };
const iReps = (km: number, iPace: number, minKm: number = floor.I): Step | null => {
  if (km < minKm) return null;
  const rep = repLengthM('I', iPace);
  return { zone: 'I', distanceM: rep, repeat: Math.floor((km * 1000) / rep), recoveryS: Math.floor(((rep / 1000) * iPace) / 30) * 30 };
};
const q = (main: (Step | null)[], paces: ZonePaces): HmSession => {
  const parts = main.filter((s): s is Step => s !== null);
  return parts.length ? { kind: 'quality', steps: wrapQ(parts, paces) } : EASY;
};
/**
 * A quality session no longer than this week's long-run cap (owner 2026-12-14): step `i` (an E or the M part) shrinks
 * by the excess, down to `minKm` (0 drops it); still too long → E + strides.
 */
const withinLong = (s: HmSession, i: number, minKm: number, longCapKm: number): HmSession => {
  if (s.kind !== 'quality') return s;
  const km = (steps: Step[]) => sessionKm({ date: '2000-01-01', kind: 'quality', steps });
  const over = km(s.steps) - longCapKm;
  const part = s.steps[i];
  if (over <= 1e-9 || !part?.distanceM) return over <= 1e-9 ? s : EASY;
  const left = floorTo(part.distanceM / 1000 - over, 0.5);
  if (left < minKm) return EASY;
  const steps = s.steps.map((st, j) => (j === i ? { ...st, distanceM: Math.round(left * 1000) } : st)).filter((st) => st.distanceM !== 0);
  return km(steps) <= longCapKm + 1e-9 ? { kind: 'quality', steps } : EASY;
};
const plainLong = (km: number): HmSession => ({ kind: 'long', steps: [E(floorTo(km, 0.5))] });

/** One HM session sized by the book's limits for this week (spec 7.3; table in Plan 2d Task 3). */
export const hmSession = (code: HmCode, { weekKm, paces, vdot, longCapKm }: HmCtx): HmSession => {
  const cap = (zone: 'M' | 'T' | 'I' | 'R') => zoneLimitKm(zone, weekKm, paces[zone]);
  const eSlow = paces.E.slow;
  const mStep = (km: number): Step => ({ zone: 'M', distanceM: Math.round(km * 1000) });
  switch (code) {
    case 'L':
      return plainLong(longCapKm);
    case 'L22':
      return plainLong(Math.min(longCapKm, HM.lastLong.share * weekKm, kmIn(HM.lastLong.maxMinutes, eSlow)));
    case 'E90':
      return plainLong(Math.min(longCapKm, kmIn(HM.e90.minutes, eSlow)));
    case 'M':
    case 'M60': {
      const km = floorTo(code === 'M' ? Math.min(HM.mDay.share * weekKm, cap('M')) : Math.min(kmIn(HM.m60.minutes, paces.M), cap('M')), 0.5);
      return km < HM.mDay.minKm ? EASY : withinLong(q([mStep(km)], paces), 1, HM.mDay.minKm, longCapKm);
    }
    case 'R':
      return q([rReps(cap('R'), repLengthM('R', paces.R))], paces);
    case 'T':
      return q([tRun(cap('T'), paces)], paces);
    case 'I':
      return q([iReps(cap('I'), paces.I)], paces);
    case 'TR':
      return q([tRun(cap('T') * HM.combo.two, paces, cf.T), rReps(cap('R') * HM.combo.two, HM.combo.rRepM, cf.R)], paces);
    case 'TcR': {
      const t = floorTo(Math.min(kmIn(QUALITY_LIMITS.T.maxContinuousMinutes, paces.T), cap('T') * HM.combo.two), TPL.T.continuousRoundKm);
      return q([t >= cf.T ? { zone: 'T', distanceM: t * 1000 } : null, rReps(cap('R') * HM.combo.two, HM.combo.rRepM, cf.R)], paces);
    }
    case 'H': {
      const fiveKPace = raceTimeForVdot(5000, vdot) / 5;
      const totalS = fiveKPace * Math.min(HM.h.maxKm, HM.h.share * weekKm);
      // Also within the I cap by distance: I pace is faster than 5K pace, so the time rule alone can pass it.
      const reps = Math.min(Math.floor(totalS / HM.h.repS), Math.floor((cap('I') * paces.I) / HM.h.repS));
      const repM = Math.floor((HM.h.repS / paces.I) * 1000);
      if ((reps * repM) / 1000 < floor.I) return EASY;
      return q([{ zone: 'I', durationS: HM.h.repS, distanceM: repM, repeat: reps, recoveryS: HM.h.jogS }], paces);
    }
    case 'TIR': {
      const third = HM.combo.three;
      return q([tRun(cap('T') * third, paces, cf.T), iReps(cap('I') * third, paces.I, cf.I), rReps(cap('R') * third, repLengthM('R', paces.R), cf.R)], paces);
    }
    case 'TET': {
      // Two blocks of half the T cap each; the floor applies to the session's whole T.
      const half = cap('T') < floor.T ? null : tByTime(cap('T') / 2, paces.T, HM.tet.repMaxS, 0);
      if (!half) return EASY;
      return withinLong(q([half, E(floorTo(Math.min(kmIn(HM.tet.eMinutes, eSlow), longCapKm), 0.5)), half], paces), 2, 0, longCapKm);
    }
    case 'ET': {
      const t = tByTime(cap('T'), paces.T, HM.et.repMaxS);
      if (!t) return EASY;
      const cd = E(kmForMinutes(WARMUP_MINUTES, eSlow));
      const et: HmSession = { kind: 'quality', steps: [E(floorTo(Math.min(kmIn(HM.et.eMinutes, eSlow), longCapKm), 0.5)), t, cd] };
      return withinLong(et, 0, kmForMinutes(WARMUP_MINUTES, eSlow), longCapKm);
    }
    case 'T5':
      return q([tByTime(cap('T'), paces.T, HM.t5.repMaxS)], paces);
    case 'T10':
      return q([tByTime(Math.min(kmIn(HM.t10.totalMinutes, paces.T), cap('T')), paces.T, HM.t10.repMaxS)], paces);
    case 'T1600x3': {
      const reps = Math.min(HM.raceT.reps, Math.floor((cap('T') * 1000) / HM.raceT.repM));
      if ((reps * HM.raceT.repM) / 1000 < floor.T) return EASY;
      return q([{ zone: 'T', distanceM: HM.raceT.repM, repeat: reps, recoveryS: HM.raceT.restS }], paces);
    }
    case 'MTM': {
      const e = kmForMinutes(HM.mtm.eMinutes, eSlow);
      const tS = HM.mtm.tMinutes * 60;
      const tM = Math.floor((tS / paces.T) * 1000);
      const m = floorTo(Math.min(cap('M'), kmIn(HM.mtm.mMinutes, paces.M), longCapKm - e - tM / 1000), 0.5);
      if (m < HM.mDay.minKm) return plainLong(longCapKm);
      return { kind: 'long', steps: [E(e), mStep(m / 2), { zone: 'T', durationS: tS, distanceM: tM }, mStep(m / 2)] };
    }
    case 'EMT': {
      const minE = kmForMinutes(WARMUP_MINUTES, eSlow);
      const t = floorTo(Math.min(kmIn(HM.emt.tMinutes, paces.T), cap('T') * HM.combo.two), TPL.T.continuousRoundKm);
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
