import type { ZonePaces } from '../paces';
import { QUALITY_LIMITS, SESSION_TEMPLATES as TPL, WARMUP_MINUTES } from '../rules';
import { floorTo, kmForMinutes, repLengthM } from './limits';
import type { QualityZone, Step } from './types';

const E = (km: number): Step => ({ zone: 'E', distanceM: Math.round(km * 1000) });
const reps = (zone: Step['zone'], repM: number, repeat: number, recoveryM: number): Step => ({ zone, distanceM: repM, repeat, recoveryM });

/** Strides at R effort, 20 s each (spec 7.3; they count 0 km). */
export const strides = (count: number, durationS: number = TPL.strides.durationS): Step => ({ zone: 'R', durationS, repeat: count });

/** E run, optionally ending with strides (6 by default, D2j). No warm-up or cool-down (owner 2026-12-14). */
export const easyRun = (km: number, withStrides: boolean, count: number = TPL.strides.count, durationS?: number): Step[] =>
  withStrides ? [E(km), strides(count, durationS)] : [E(km)];

/** A quality session's main steps between a 10-min E warm-up and cool-down (spec 7.3). */
export const wrapQ = (main: Step[], paces: ZonePaces): Step[] => {
  const e = E(kmForMinutes(WARMUP_MINUTES, paces.E.slow));
  return [e, ...main, e];
};

/**
 * One quality session from its fast km (spec 7.3): R reps with an equal jog; I reps with a jog of the rep time
 * (rounded down to 30 s); T continuous up to 20 min, else 1600 m cruise reps with 1 min rest.
 */
export const qualitySession = (zone: QualityZone, fastKm: number, paces: ZonePaces): Step[] => {
  if (zone === 'R') {
    const rep = repLengthM('R', paces.R);
    return wrapQ([reps('R', rep, Math.floor((fastKm * 1000) / rep), rep)], paces);
  }
  if (zone === 'I') {
    const rep = repLengthM('I', paces.I);
    const jogS = Math.floor(((rep / 1000) * paces.I) / 30) * 30;
    return wrapQ([{ zone: 'I', distanceM: rep, repeat: Math.floor((fastKm * 1000) / rep), recoveryS: jogS }], paces);
  }
  if (fastKm * paces.T <= QUALITY_LIMITS.T.maxContinuousMinutes * 60) {
    return wrapQ([{ zone: 'T', distanceM: floorTo(fastKm, TPL.T.continuousRoundKm) * 1000 }], paces);
  }
  return wrapQ([{ zone: 'T', distanceM: TPL.T.repM, repeat: Math.floor((fastKm * 1000) / TPL.T.repM), recoveryS: TPL.T.restS }], paces);
};

/**
 * Long run of `km` (D2n): FM M after the first 30% (two segments above 8 km). Total stays `km`.
 */
export const longRun = (km: number, extra: { mKm?: number }): Step[] => {
  const { fmLongM } = TPL;
  if (extra.mKm) {
    const start = floorTo(km * fmLongM.startShare, fmLongM.startRoundKm);
    const split = extra.mKm > fmLongM.splitAboveKm;
    const m: Step = split
      ? reps('M', (extra.mKm * 1000) / 2, 2, fmLongM.gapM)
      : { zone: 'M', distanceM: extra.mKm * 1000 };
    const rest = km - start - extra.mKm - (split ? fmLongM.gapM / 1000 : 0);
    return [E(start), m, E(rest)];
  }
  return [E(km)];
};
