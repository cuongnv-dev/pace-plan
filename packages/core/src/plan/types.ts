/** Calendar date `YYYY-MM-DD`, no time zone. */
export type IsoDate = string;
/** 0 = Monday … 6 = Sunday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type Goal = 'HM' | 'FM';
export type RunsPerWeek = 3 | 4 | 5 | 6;
/** `pre` is week 0 (leftover days before the first Monday). */
export type Phase = 'pre' | 'I' | 'II' | 'III' | 'IV';
export type StepZone = 'E' | 'M' | 'T' | 'I' | 'R' | 'race';
/** Zones of a quality session (spec 7.3). */
export type QualityZone = 'T' | 'I' | 'R';

/** One step of a session (spec 7.3 session model). Between reps: `recoveryM` an E jog by distance, `recoveryS` rest or jog by time. */
export type Step = { zone: StepZone; distanceM?: number; durationS?: number; repeat?: number; recoveryM?: number; recoveryS?: number };
export type SessionKind = 'easy' | 'long' | 'quality' | 'test' | 'race';
export type Session = { date: IsoDate; kind: SessionKind; steps: Step[] };

export type Week = {
  /** 0 = week 0, then 1..N. */
  index: number;
  phase: Phase;
  start: IsoDate;
  days: number;
  km: number;
  recovery: boolean;
  taper: boolean;
  sessions: Session[];
};

/** Create-plan form (spec 5.4) plus today's date and the current VDOT. */
export type PlanInput = {
  goal: Goal;
  today: IsoDate;
  raceDate: IsoDate;
  goalTimeS: number;
  runsPerWeek: RunsPerWeek;
  longRunDay: Weekday;
  currentKmPerWeek: number;
  longestRunKm: number;
  canRun5k: boolean;
  vdot: number;
};

export type Plan = { goal: Goal; raceDate: IsoDate; weeks: Week[]; peakKm: number; maxLongRunKm: number };
