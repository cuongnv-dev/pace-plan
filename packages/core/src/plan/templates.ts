import { QUALITY_LIMITS, SESSION_TEMPLATES as TPL } from '../rules';
import { floorTo } from './limits';
import type { Step } from './types';

const E = (km: number): Step => ({ zone: 'E', distanceM: Math.round(km * 1000) });
const reps = (zone: Step['zone'], repM: number, repeat: number, recoveryM: number): Step => ({ zone, distanceM: repM, repeat, recoveryM });
const wrap = (main: Step): Step[] => [E(TPL.warmupM / 1000), main, E(TPL.cooldownM / 1000)];

/** E run, optionally ending with strides (D2j; strides count 0 km). */
export const easyRun = (km: number, strides: boolean): Step[] =>
  strides ? [E(km), { zone: 'R', durationS: TPL.strides.durationS, repeat: TPL.strides.count }] : [E(km)];

/**
 * One quality session from its fast km (D2i, k, l, m). T keeps its total under the split-T limit
 * (⚠ 30 min) at the creation T pace.
 */
export const qualitySession = (zone: 'T' | 'I' | 'R', fastKm: number, tPaceSecPerKm: number): Step[] => {
  if (zone === 'R') return wrap(reps('R', TPL.R.repM, Math.floor((fastKm * 1000) / TPL.R.repM), TPL.R.jogM));
  if (zone === 'I') return wrap(reps('I', TPL.I.repM, Math.floor((fastKm * 1000) / TPL.I.repM), TPL.I.jogM));
  if (fastKm < TPL.T.continuousBelowKm) return wrap({ zone: 'T', distanceM: floorTo(fastKm, TPL.T.continuousRoundKm) * 1000 });
  let count = Math.floor((fastKm * 1000) / TPL.T.repM);
  const maxS = QUALITY_LIMITS.T.maxSplitMinutes * 60;
  while (count > 1 && (count * TPL.T.repM * tPaceSecPerKm) / 1000 > maxS) count--;
  return wrap(reps('T', TPL.T.repM, count, TPL.T.jogM));
};

/**
 * Long run of `km` (D2n, o): FM M after the first 30% (two segments above 8 km), or HM ending with
 * 2 T reps of `hmTRepM` (10 min at the creation T pace, computed by the caller). Total stays `km`.
 */
export const longRun = (km: number, extra: { mKm?: number; hmTRepM?: number }): Step[] => {
  const { fmLongM, hmLongT } = TPL;
  if (extra.mKm) {
    const start = floorTo(km * fmLongM.startShare, fmLongM.startRoundKm);
    const split = extra.mKm > fmLongM.splitAboveKm;
    const m: Step = split
      ? reps('M', (extra.mKm * 1000) / 2, 2, fmLongM.gapM)
      : { zone: 'M', distanceM: extra.mKm * 1000 };
    const rest = km - start - extra.mKm - (split ? fmLongM.gapM / 1000 : 0);
    return [E(start), m, E(rest)];
  }
  if (extra.hmTRepM) {
    const tKm = (hmLongT.reps * extra.hmTRepM + (hmLongT.reps - 1) * hmLongT.jogM) / 1000;
    return [E(km - tKm), reps('T', extra.hmTRepM, hmLongT.reps, hmLongT.jogM)];
  }
  return [E(km)];
};

/** Mid-plan test race with warm-up and cool-down (D2i). */
export const testSession = (distanceM: number): Step[] => [E(TPL.warmupM / 1000), { zone: 'race', distanceM }, E(TPL.cooldownM / 1000)];
