import { addDays, daysBetween } from './plan/dates';
import { RESULT_AGE, VDOT_UPDATE } from './rules';
import type { IsoDate } from './plan/types';

/** A confirmed VDOT: the day it was applied and the date of the result behind it. */
export type VdotPoint = { vdot: number; appliedOn: IsoDate; resultDate: IsoDate | null };
export type VdotUpdate =
  | { kind: 'first'; vdot: number }
  | { kind: 'raise'; vdot: number; capped: boolean }
  | { kind: 'lower'; vdot: number }
  | { kind: 'keep'; reason: 'old' | 'same' | 'noise' | 'badConditions' }
  | { kind: 'keep'; reason: 'tooSoon'; from: IsoDate };

/**
 * What a result does to the VDOT (spec 7.5). `before` is the VDOT in force (null if none), `on` the day the new one would apply.
 * A correction passes the entry before the wrong one and the day the wrong one was applied.
 */
export function vdotUpdate(args: {
  result: { vdot: number; date: IsoDate };
  badConditions: boolean;
  before: VdotPoint | null;
  on: IsoDate;
}): VdotUpdate {
  const { result, badConditions, before, on } = args;
  const tenths = Math.round(result.vdot * 10);
  if (!before) return { kind: 'first', vdot: tenths / 10 };
  if (daysBetween(result.date, on) > RESULT_AGE.staleAfterDays || (before.resultDate !== null && result.date <= before.resultDate))
    return { kind: 'keep', reason: 'old' };
  // Tenths, not floats: 50.3 − 49.3 is not exactly 1.
  const beforeTenths = Math.round(before.vdot * 10);
  const diff = tenths - beforeTenths;
  if (diff === 0) return { kind: 'keep', reason: 'same' };
  if (diff < 0) {
    if (badConditions) return { kind: 'keep', reason: 'badConditions' };
    if (-diff <= VDOT_UPDATE.noise * 10) return { kind: 'keep', reason: 'noise' };
    return { kind: 'lower', vdot: tenths / 10 };
  }
  const from = addDays(before.appliedOn, VDOT_UPDATE.minDaysBeforeRaise);
  if (on < from) return { kind: 'keep', reason: 'tooSoon', from };
  const max = VDOT_UPDATE.maxRaise * 10;
  return { kind: 'raise', vdot: (beforeTenths + Math.min(diff, max)) / 10, capped: diff > max };
}
