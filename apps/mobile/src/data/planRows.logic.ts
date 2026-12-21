import { DEFAULT_FM_PLAN, mOverCap, TIME_PLANS, type IsoDate, type Plan, type PlanInput, type Session, type SessionKind, type Step, type Week } from '@paceplan/core';

/** A week row (jsonb): the FM week VDOT and the dates of its optional (book bold) and race-slot sessions ride along. */
type WeekRow = Omit<Week, 'sessions'> & { optionalDates?: IsoDate[]; raceSlotDates?: IsoDate[] };
type SessionRow = {
  week_index: number;
  session_date: IsoDate;
  kind: SessionKind;
  steps: Step[];
};

/** Dates of the sessions carrying `flag`, left out of the row when none. */
const flagDates = (sessions: Session[], flag: 'optional' | 'raceSlot', key: 'optionalDates' | 'raceSlotDates') => {
  const dates = sessions.filter((s) => s[flag]).map((s) => s.date);
  return dates.length ? { [key]: dates } : {};
};

/** A plan as `create_plan` takes it: weeks without sessions, sessions flat with their week index. */
export const toPlanRows = (plan: Plan) => ({
  p_weeks: plan.weeks.map(({ index, phase, start, days, km, recovery, taper, vdot, sessions }): WeekRow => ({
    index,
    phase,
    start,
    days,
    km,
    recovery,
    taper,
    ...(vdot !== undefined ? { vdot } : {}),
    ...flagDates(sessions, 'optional', 'optionalDates'),
    ...flagDates(sessions, 'raceSlot', 'raceSlotDates'),
  })),
  p_sessions: plan.weeks.flatMap((w) =>
    w.sessions.map((s): SessionRow => ({
      week_index: w.index,
      session_date: s.date,
      kind: s.kind,
      steps: s.steps,
    })),
  ),
  p_peak_km: plan.peakKm,
  p_max_long_run_km: plan.maxLongRunKm,
});

/** The stored rows back into a Plan: each session goes into its week, in date order. */
export const fromPlanRows = (
  plan: {
    input: PlanInput;
    weeks: WeekRow[];
    peak_km: number;
    max_long_run_km: number;
  },
  sessions: {
    week_index: number;
    session_date: string;
    kind: string;
    steps: Step[];
  }[],
): Plan => {
  const sorted = [...sessions].sort((a, b) => a.session_date.localeCompare(b.session_date));
  const built = {
    goal: plan.input.goal,
    raceDate: plan.input.raceDate,
    weeks: plan.weeks.map(({ optionalDates = [], raceSlotDates = [], ...w }) => ({
      ...w,
      sessions: sorted
        .filter((s) => s.week_index === w.index)
        .map((s) => ({
          date: s.session_date,
          kind: s.kind as SessionKind,
          steps: s.steps,
          ...(optionalDates.includes(s.session_date) ? { optional: true as const } : {}),
          ...(raceSlotDates.includes(s.session_date) ? { raceSlot: true as const } : {}),
        })),
    })),
    peakKm: plan.peak_km,
    maxLongRunKm: plan.max_long_run_km,
    ...(plan.input.goal === 'FM' ? { fmPlan: plan.input.fmPlan ?? DEFAULT_FM_PLAN } : {}),
  };
  // The time plans' warning is derived, not stored (no schema change).
  return built.fmPlan && TIME_PLANS.includes(built.fmPlan) && mOverCap(built)
    ? { ...built, warnings: ['mOverCap'] }
    : built;
};

/**
 * The race session of each archived plan that was still the plan in use on its race day, by that day. `races`: the race of
 * every plan, the oldest plan first, with the day that plan was made.
 */
export const pastRaces = (races: { id: number; session_date: IsoDate; plans: { today: IsoDate } }[]): Record<IsoDate, number> =>
  Object.fromEntries(races.filter((r, i) => i + 1 < races.length && r.session_date <= races[i + 1].plans.today).map((r) => [r.session_date, r.id]));
