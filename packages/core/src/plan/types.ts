/** Calendar date `YYYY-MM-DD`, no time zone. */
export type IsoDate = string;
/** 0 = Monday … 6 = Sunday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type Goal = 'HM' | 'FM';
export type RunsPerWeek = 3 | 4 | 5 | 6 | 7;
/** `pre` is week 0 (fewer than 4 leftover days before week 1). */
export type Phase = 'pre' | 'I' | 'II' | 'III' | 'IV';
/** `W` = walking (Basic plan); it has no pace. */
export type StepZone = 'E' | 'M' | 'T' | 'I' | 'R' | 'W' | 'race';
/** Zones of a quality session (spec 7.3). */
export type QualityZone = 'T' | 'I' | 'R';

/** What the runner does between reps: easy running, walking, or a full rest, as the book's cell says. */
export type Recovery = 'jog' | 'walk' | 'rest';

/** One step of a session (spec 7.3 session model). Between reps: `recoveryM` an E jog by distance, or `recoveryS` with its `recovery`; a timed jog or walk also holds its estimated metres in `recoveryM`. */
export type Step = { zone: StepZone; distanceM?: number; durationS?: number; repeat?: number; recoveryM?: number; recoveryS?: number; recovery?: Recovery };
export type SessionKind = 'easy' | 'long' | 'quality' | 'test' | 'race';
/** FM plans from Daniels Ch.14 (2e-b … 2e-d extend it). */
export type FmPlanId = '2Q' | 'cycle4' | 'final12' | 'final18' | 'final18Time' | 'cycle5' | 'basic';

export type Session = { date: IsoDate; kind: SessionKind; steps: Step[]; /** Book's bold (optional) cell. */ optional?: true;
  /** The book's race slot: a normal session that may be replaced by a race (spec 7.3). */ raceSlot?: true };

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
  /** Training VDOT of the week (FM book blocks); paces come from it. */
  vdot?: number;
};

export type ConsistentWeeks = '<4' | '4-5' | '6+';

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
  vdot: number;
  /** Longest run of the last 6 weeks in minutes (FM profile, Q-e1); `completeLongestRun` fills it from km or the reverse. */
  longestRunMin?: number;
  /** Fast workouts in the last 6 weeks (FM profile); absent counts as no. */
  fastWorkouts6w?: boolean;
  /** Consistent running before the plan (FM profile); absent counts as '<4'. */
  consistentWeeks?: ConsistentWeeks;
  /** FM plan program; absent = `DEFAULT_FM_PLAN` (2Q). */
  fmPlan?: FmPlanId;
};

/** `mOverCap`: a time plan holds an M run longer than the book's general M limit (D19); shown, not a violation. */
export type PlanWarning = 'mOverCap';
export type Plan = { goal: Goal; raceDate: IsoDate; weeks: Week[]; peakKm: number; maxLongRunKm: number; /** FM program the plan follows. */ fmPlan?: FmPlanId;
  warnings?: PlanWarning[] };
