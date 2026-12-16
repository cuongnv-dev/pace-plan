import { vdotFromResult, type ConsistentWeeks, type Goal, type goalCheck, type MinimumCheck, type Plan, type PlanInput, type RaceResult, type RunsPerWeek, type Weekday } from '@paceplan/core';

import type { Profile } from './planApi';

export type GoalValues = { goal: Goal; raceDate: Date; goalTime: string };
export type ProfileValues = {
  km: string;
  longestUnit: 'km' | 'min';
  longest: string;
  runsPerWeek: RunsPerWeek;
  longRunDay: Weekday;
  fastWorkouts: boolean | null;
  consistentWeeks: ConsistentWeeks | null;
  canRun5k: boolean | null;
  name: string;
  birthYear: string;
  sex: 'male' | 'female' | null;
  weightKg: string;
  heightCm: string;
};
export type PlanDraft = {
  /** Typed values, kept across steps so going back loses nothing. */
  goal?: GoalValues;
  profile?: ProfileValues;
  /** Set when the profile step is valid. */
  input?: PlanInput;
  personal?: Profile;
  firstResult?: RaceResult | null;
  /** Set by the generating step: the plan of `input` and what the review says about it. */
  checked?: { plan: Plan; goal: ReturnType<typeof goalCheck>; minimums: MinimumCheck };
  /** A first result already stored by a save that failed after it: the retry reuses its row. */
  savedResult?: { id: number; result: RaceResult };
  /** A profile already stored by a save that failed after it: the retry writes it again, emptied fields too. */
  profileSaved?: boolean;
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

/**
 * The VDOT a plan starts from (D4e): the saved one, else the pending Pace result's, rounded to 1 decimal.
 * `firstResult` is that pending result only when nothing is saved yet. null: neither exists (D4h).
 */
export function resolveStart(dataVdot: number | null, pending: RaceResult | null): { vdot: number; firstResult: RaceResult | null } | null {
  if (dataVdot !== null) return { vdot: dataVdot, firstResult: null };
  if (!pending) return null;
  return { vdot: Math.round(vdotFromResult(pending.distanceM, pending.durationS) * 10) / 10, firstResult: pending };
}
