import { PLAN_INPUT_LIMITS, validateResult, type IsoDate, type RaceResult } from '@paceplan/core';

import { fromIsoDate, readIsoDate, toIsoDate } from '@/i18n/isoDate';

import type { AnswerValues, GoalValues, PlanDraft } from './planDraft';

export const answersOf = ({ km, longestUnit, longest, runsPerWeek, longRunDay, fastWorkouts, consistentWeeks }: AnswerValues): AnswerValues => ({
  km, longestUnit, longest, runsPerWeek, longRunDay, fastWorkouts, consistentWeeks,
});

/** What the phone keeps of a draft: never the name, the birth year, the sex, the weight or the height (D8). */
export const storedDraft = (userId: string, { goal, profile, pending, input, lastInput }: PlanDraft) => ({
  userId,
  goal: goal && { ...goal, raceDate: toIsoDate(goal.raceDate) },
  answers: profile && answersOf(profile),
  pending,
  input: input ?? lastInput,
});

type Fields<T> = { [K in keyof T]?: unknown };
const fields = <T>(value: unknown): Fields<T> => (typeof value === 'object' && value !== null ? value : {});
const isInt = (n: unknown, min: number, max: number) => Number.isInteger(n) && (n as number) >= min && (n as number) <= max;

const isGoal = (g: Fields<GoalValues>) => (g.goal === 'HM' || g.goal === 'FM') && readIsoDate(g.raceDate) !== null && typeof g.goalTime === 'string';
const isAnswers = (a: Fields<AnswerValues>) =>
  typeof a.km === 'string' &&
  (a.longestUnit === 'km' || a.longestUnit === 'min') &&
  typeof a.longest === 'string' &&
  isInt(a.runsPerWeek, PLAN_INPUT_LIMITS.runsPerWeek.min, PLAN_INPUT_LIMITS.runsPerWeek.max.HM) &&
  isInt(a.longRunDay, 0, 6) &&
  (a.fastWorkouts === null || typeof a.fastWorkouts === 'boolean') &&
  [null, '<4', '4-5', '6+'].includes(a.consistentWeeks as string | null);
const isResult = (r: Fields<RaceResult>, today: IsoDate) =>
  Number.isFinite(r.distanceM) && Number.isFinite(r.durationS) && readIsoDate(r.date) !== null && validateResult(r as RaceResult, today).ok;

/** Reads it back for `userId`. Another version of the app may have written it, so each part that is not whole is left out. */
export function readStoredDraft(stored: unknown, userId: string, today: IsoDate): PlanDraft {
  const { userId: owner, goal, answers, pending, input } = fields<ReturnType<typeof storedDraft>>(stored);
  if (owner !== userId) return {};
  return {
    ...(isGoal(fields(goal)) && { goal: { ...(goal as GoalValues), raceDate: fromIsoDate((goal as { raceDate: IsoDate }).raceDate) } }),
    ...(isAnswers(fields(answers)) && { profile: answersOf(answers as AnswerValues) }),
    ...(isResult(fields(pending), today) && { pending: pending as RaceResult }),
    ...(typeof input === 'object' && input !== null && { lastInput: input as PlanDraft['lastInput'] }),
  };
}
