import { shownVdot, type ConsistentWeeks, type Goal, type goalCheck, type MinimumCheck, type Plan, type PlanInput, type RaceResult, type RunsPerWeek, type Weekday } from '@paceplan/core';

import type { Profile } from './planApi';
import type { KnownProfile } from './profile.logic';

export type GoalValues = { goal: Goal; raceDate: Date; goalTime: string };
/** What the profile step asks about training. */
export type AnswerValues = {
  km: string;
  longestUnit: 'km' | 'min';
  longest: string;
  runsPerWeek: RunsPerWeek;
  longRunDay: Weekday;
  fastWorkouts: boolean | null;
  consistentWeeks: ConsistentWeeks | null;
};
export type ProfileValues = AnswerValues & {
  name: string;
  birthYear: string;
  sex: 'male' | 'female' | null;
  weightKg: string;
  heightCm: string;
};
export type PlanDraft = {
  /** Typed values, kept across steps so going back loses nothing. */
  goal?: GoalValues;
  /** Without the personal fields once "Thông tin cá nhân" tried to save its own: the step then reads them from the saved data. */
  profile?: AnswerValues & Partial<ProfileValues>;
  /** What is stored of the personal fields, as far as known: from when the step was opened, then after each try to save them. */
  profileKnown?: KnownProfile;
  /** Set when the profile step is valid. */
  input?: PlanInput;
  personal?: Profile;
  firstResult?: RaceResult | null;
  /** Set by the generating step: the plan of `input` and what the review says about it. */
  checked?: { plan: Plan; goal: ReturnType<typeof goalCheck>; minimums: MinimumCheck };
  /** The first results of saves without an answer: they may be stored. */
  tried?: RaceResult[];
  /** The plan of such a save may be stored too. */
  planTried?: boolean;
};

// Create-plan state across the steps. Memory only: it holds a name and a weight, so PlanDataProvider clears it on sign-out.
let draft: PlanDraft = {};

export const getPlanDraft = (): PlanDraft => draft;
export const patchPlanDraft = (patch: Partial<PlanDraft>) => {
  draft = { ...draft, ...patch };
};
export const clearPlanDraft = () => {
  draft = {};
};
const answersOf = ({ km, longestUnit, longest, runsPerWeek, longRunDay, fastWorkouts, consistentWeeks }: AnswerValues): AnswerValues => ({
  km, longestUnit, longest, runsPerWeek, longRunDay, fastWorkouts, consistentWeeks,
});
/** Leaves the typed copy of the personal fields behind, for the saved ones. */
export const dropDraftPersonal = () => {
  patchPlanDraft({ personal: undefined, profileKnown: undefined, profile: draft.profile && answersOf(draft.profile) });
};

/**
 * The VDOT a plan starts from (D4e): the saved one, else the pending Pace result's, rounded to 1 decimal.
 * `firstResult` is that pending result only when nothing is saved yet. null: neither exists (D4h).
 */
export function resolveStart(dataVdot: number | null, pending: RaceResult | null): { vdot: number; firstResult: RaceResult | null } | null {
  if (dataVdot !== null) return { vdot: dataVdot, firstResult: null };
  if (!pending) return null;
  return { vdot: shownVdot(pending.distanceM, pending.durationS), firstResult: pending };
}
