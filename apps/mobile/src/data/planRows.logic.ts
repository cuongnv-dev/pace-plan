import type { IsoDate, Plan, PlanInput, SessionKind, Step, Week } from '@paceplan/core';

type WeekRow = Omit<Week, 'sessions'>;
type SessionRow = {
  week_index: number;
  session_date: IsoDate;
  kind: SessionKind;
  steps: Step[];
};

/** A plan as `create_plan` takes it: weeks without sessions, sessions flat with their week index. */
export const toPlanRows = (plan: Plan) => ({
  p_weeks: plan.weeks.map(({ index, phase, start, days, km, recovery, taper, test }): WeekRow => ({
    index,
    phase,
    start,
    days,
    km,
    recovery,
    taper,
    test,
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
  return {
    goal: plan.input.goal,
    raceDate: plan.input.raceDate,
    weeks: plan.weeks.map((w) => ({
      ...w,
      sessions: sorted
        .filter((s) => s.week_index === w.index)
        .map((s) => ({
          date: s.session_date,
          kind: s.kind as SessionKind,
          steps: s.steps,
        })),
    })),
    peakKm: plan.peak_km,
    maxLongRunKm: plan.max_long_run_km,
  };
};
