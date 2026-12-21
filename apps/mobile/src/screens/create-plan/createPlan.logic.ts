import { parseDuration, validateGoal, validateResult, type RaceResult, type ResultWarning } from '@paceplan/core';

import type { VdotEntry } from '@/data/planApi';
import type { GoalValues } from '@/data/planDraft';
import { toIsoDate } from '@/i18n/isoDate';

export type GoalErrors = { raceDate?: 'raceTooSoon' | 'raceTooFar'; goalTime?: 'durationInvalid' | 'goalTimeOutOfRange' };
export type GoalRead = { ok: true; goalTimeS: number } | { ok: false; errors: GoalErrors };

/** Reads the goal step: time syntax, then core's race-date window and goal-time range, each error on its field. */
export function readGoal(v: GoalValues, today: string): GoalRead {
  const goalTimeS = parseDuration(v.goalTime);
  const errors: GoalErrors = {};
  // With a bad time core still checks the date, so one tap shows every problem (0 s is only a placeholder).
  for (const e of validateGoal({ goal: v.goal, today, raceDate: toIsoDate(v.raceDate), goalTimeS: goalTimeS ?? 0 })) {
    if (e === 'goalTimeOutOfRange') errors.goalTime = e;
    else if (e === 'raceTooSoon' || e === 'raceTooFar') errors.raceDate = e;
  }
  if (goalTimeS === null) errors.goalTime = 'durationInvalid';
  return goalTimeS !== null && !Object.keys(errors).length ? { ok: true, goalTimeS } : { ok: false, errors };
}

/** The age warning (spec 7.2) of the result behind the VDOT in force. */
export function savedResultWarning(newest: VdotEntry | undefined, today: string): ResultWarning | undefined {
  const check = newest?.result && validateResult(newest.result, today);
  return check?.ok ? check.warnings[0] : undefined;
}

/** Whether the VDOT in force comes from this result. */
export const isSavedResult = (typed: RaceResult, newest: VdotEntry | undefined): boolean =>
  (['distanceM', 'durationS', 'date'] as const).every((key) => newest?.result?.[key] === typed[key]);
