import type { ZonePaces } from '../paces';
import { QUALITY_LIMITS, SESSION_TEMPLATES as TPL, WARMUP_MINUTES } from '../rules';
import { floorTo, kmForMinutes, repLengthM, timedRecovery, tRestS } from './limits';
import type { QualityZone, Step } from './types';

const E = (km: number): Step => ({ zone: 'E', distanceM: Math.round(km * 1000) });
const reps = (zone: Step['zone'], repM: number, repeat: number, recoveryM: number): Step => ({ zone, distanceM: repM, repeat, recoveryM });

/** Strides at R effort, 20 s each with 1 min rest (spec 7.3; they count 0 km). */
export const strides = (count: number, durationS: number = TPL.strides.durationS, restS: number = TPL.strides.restS): Step => ({
  zone: 'R', durationS, repeat: count, recoveryS: restS, recovery: 'rest',
});

/** E run, optionally ending with strides (6 by default, D2j). No warm-up or cool-down (owner 2026-12-14). */
export const easyRun = (km: number, withStrides: boolean, count: number = TPL.strides.count, durationS?: number, restS?: number): Step[] =>
  withStrides ? [E(km), strides(count, durationS, restS)] : [E(km)];

/** A quality session's main steps between a 10-min E warm-up and cool-down (spec 7.3). */
export const wrapQ = (main: Step[], paces: ZonePaces): Step[] => {
  const e = E(kmForMinutes(WARMUP_MINUTES, paces.E.slow));
  return [e, ...main, e];
};

/**
 * One quality session from its fast km (spec 7.3): R reps with an equal jog; I reps with a jog of the rep time
 * (rounded down to 30 s); T continuous up to 20 min, else 1600 m cruise reps with `tRestS`.
 */
export const qualitySession = (zone: QualityZone, fastKm: number, paces: ZonePaces): Step[] => {
  if (zone === 'R') {
    const rep = repLengthM('R', paces.R);
    return wrapQ([reps('R', rep, Math.floor((fastKm * 1000) / rep), rep)], paces);
  }
  if (zone === 'I') {
    const rep = repLengthM('I', paces.I);
    const jogS = Math.floor(((rep / 1000) * paces.I) / 30) * 30;
    return wrapQ([{ zone: 'I', distanceM: rep, repeat: Math.floor((fastKm * 1000) / rep), ...timedRecovery('jog', jogS, paces.E.slow) }], paces);
  }
  if (fastKm * paces.T <= QUALITY_LIMITS.T.maxContinuousMinutes * 60) {
    return wrapQ([{ zone: 'T', distanceM: floorTo(fastKm, TPL.T.continuousRoundKm) * 1000 }], paces);
  }
  return wrapQ([{ zone: 'T', distanceM: TPL.T.repM, repeat: Math.floor((fastKm * 1000) / TPL.T.repM), recoveryS: tRestS(TPL.T.repM / 1000, paces.T), recovery: 'rest' }], paces);
};
