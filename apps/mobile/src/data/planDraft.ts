import 'expo-sqlite/localStorage/install';

import { shownVdot, type ConsistentWeeks, type Goal, type goalCheck, type MinimumCheck, type Plan, type PlanInput, type RaceResult, type RunsPerWeek, type Weekday } from '@paceplan/core';

import { readStored } from '@/auth/readStored';
import { storedSession } from '@/auth/supabase';
import { toIsoDate } from '@/i18n/isoDate';

import { answersOf, readStoredDraft, storedDraft } from './planDraft.logic';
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
  /** The last result of the Pace calculator (D4c). */
  pending?: RaceResult;
  /** Typed values, kept across steps so going back loses nothing. */
  goal?: GoalValues;
  /** Without the personal fields once "Thông tin cá nhân" tried to save its own: the step then reads them from the saved data. */
  profile?: AnswerValues & Partial<ProfileValues>;
  /** What is stored of the personal fields, as far as known: from when the step was opened, then after each try to save them. */
  profileKnown?: KnownProfile;
  /** Set when the profile step is valid. */
  input?: PlanInput;
  /** `input` as it was before the app was closed: the same answers get the FM plan chosen then. */
  lastInput?: PlanInput;
  personal?: Profile;
  firstResult?: RaceResult | null;
  /** Set by the generating step: the plan of `input` and what the review says about it. */
  checked?: { plan: Plan; goal: ReturnType<typeof goalCheck>; minimums: MinimumCheck };
  /** The first results of failed saves: they may be stored. */
  tried?: RaceResult[];
  /** The plan of such a save may be stored too. An error is no proof that it is not: a gateway gives a 504 of its own. */
  planTried?: boolean;
};

// Create-plan state across the steps, until the plan is saved or the runner signs out (PlanDataProvider). The goal and the
// training answers are also kept on the phone, for when iOS closes the app meanwhile (D8).
const KEY = 'planDraft';
let draft: PlanDraft = {};
let readFor: string | null = null; // the account whose kept draft was read

const account = () => storedSession()?.user.id ?? null;

export const getPlanDraft = (): PlanDraft => {
  const userId = account();
  if (userId !== null && readFor !== userId) {
    readFor = userId;
    draft = { ...readStoredDraft(readStored(KEY), userId, toIsoDate(new Date())), ...draft };
  }
  return draft;
};
export const patchPlanDraft = (patch: Partial<PlanDraft>) => {
  draft = { ...getPlanDraft(), ...patch };
  const userId = account();
  if (userId === null || !(draft.goal || draft.profile)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(storedDraft(userId, draft)));
  } catch {
    // Not kept, but the form goes on.
  }
};
export const clearPlanDraft = () => {
  draft = {};
  try {
    localStorage.removeItem(KEY);
  } catch {
    // It still has its owner's id, so nobody else sees it.
  }
};
/** Leaves the typed copy of the personal fields behind, for the saved ones. */
export const dropDraftPersonal = () => {
  const { profile } = getPlanDraft();
  patchPlanDraft({ personal: undefined, profileKnown: undefined, profile: profile && answersOf(profile) });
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
