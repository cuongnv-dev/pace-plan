import { FM_FINAL18 } from '../../rules';
import type { Plan, PlanInput } from '../types';
import { generateFm } from './generate';
import { mOverCap } from './warnings';
import { FINAL18_KM, FINAL18_RACE_KM, FINAL18_RACE_TIME, FINAL18_TIME } from './final18Tables';

/**
 * Daniels' Final 18 weeks (Tables 14.7 km, 14.8 time; plan 2e-c): one or two printed sessions a week, the first on the
 * long-run day when L / M, else on day 4; week km = p × P (time: p = 1), VDOT now. Tables are keyed by week from the start.
 */
export const generateFinal18 = (input: PlanInput, mode: 'km' | 'time'): Plan => {
  const [table, race] = mode === 'km' ? [FINAL18_KM, FINAL18_RACE_KM] : [FINAL18_TIME, FINAL18_RACE_TIME];
  const plan = generateFm(input, {
    id: mode === 'km' ? 'final18' : 'final18Time',
    nativeWeeks: FM_FINAL18.nativeWeeks,
    vdotOffset: FM_FINAL18.vdotOffset,
    byTime: mode === 'time',
    week: (w) => table[FM_FINAL18.nativeWeeks + 1 - w],
    race: () => race,
  });
  return mode === 'time' && mOverCap(plan) ? { ...plan, warnings: ['mOverCap'] } : plan;
};
