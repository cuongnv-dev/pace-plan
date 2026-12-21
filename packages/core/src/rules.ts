// Every training/product threshold lives here, each with its source label (spec section 7).
import { RACE_DISTANCE_M } from './distances';

/** Accepted race result for VDOT. [CHOSEN] spec 7.2 */
export const RESULT_LIMITS = {
  minDistanceM: 1500,
  maxDistanceM: RACE_DISTANCE_M.FM,
  minDurationS: 210, // 3.5 min
  maxDurationS: 21600, // 6 h
} as const;

/**
 * Accepted VDOT of a race result, both ends included; outside it the result is rejected (spec 7.2).
 * [DANIELS Table 5.2 starts at VDOT 30; Table 5.3 (VDOT 20–29, beginners) has no E paces] owner 2026-12-14
 */
export const VDOT_LIMITS = {
  min: 30,
  max: 85,
} as const;

/**
 * Zone paces from VDOT, fitted to book Table 5.2 (p136–138), never a copied table (spec 7.1).
 * T and I are fractions of VDOT: the pace whose VO2 cost is fraction × VDOT. The E ends are fractions too,
 * changing with VDOT; M is the predicted marathon pace plus a slowdown below VDOT 46; R is I minus a gap per 400 m.
 * Curves are [VDOT, value] points joined by straight lines; outside the points the end segment continues.
 * [DANIELS Ch.4 zone ranges, Table 5.2 fit 2026-12-14]
 */
export const ZONE_FRACTIONS = {
  /** [DANIELS Ch.4 83–88%; Table 5.2 fit, max error 0.7 s/km over the sampled rows] */
  T: 0.88,
  /** [DANIELS Ch.4 95–100%; Table 5.2 fit, max error 0.7 s/km over the sampled rows] */
  I: 0.975,
} as const;

/** E fast and slow ends as fractions of VDOT. [DANIELS Table 5.2 fit 2026-12-14, max error 0.9 s/km over 11 sampled rows] */
export const E_FRACTION_CURVES = {
  fast: [[30, 0.7245], [85, 0.74]],
  slow: [[30, 0.6357], [55, 0.6286], [85, 0.6286]],
} as const satisfies Record<'fast' | 'slow', readonly (readonly [number, number])[]>;

/** M slower than the predicted marathon pace, s/km (the book's M is slower for slow runners). [DANIELS Table 5.2 fit 2026-12-14, max error 0.5 s/km at VDOT 30–50] */
export const M_SLOWER_S_PER_KM: readonly (readonly [number, number])[] = [[30, 11], [36, 5], [46, 0], [85, 0]];

/**
 * R = I − gap × 2.5 (gap in s per 400 m). The book states a 6 s rule near VDOT 60, 7 s near 50, 8 s near 40 (p136);
 * its table opens to ~8.9 s by VDOT 38, drops to ~6 s by 52 and is a little wider again near 74.
 * [DANIELS p136 + Table 5.2 fit 2026-12-21, max error 1.7 s/km over all 56 rows, each at its longest printed distance; flat below VDOT 30, Table 5.3]
 */
export const R_GAP_S_PER_400M: readonly (readonly [number, number])[] = [[27, 7.7], [30, 7.7], [38, 8.9], [47, 8.6], [52, 5.9], [74, 6.8], [85, 6.2]];

/** I slower than its fraction below VDOT 30, s/km: only the training VDOT of a block goes there. R moves with it. [DANIELS Table 5.3 fit 2026-12-21, max error 1.9 s/km for I and R at VDOT 27–29] */
export const I_SLOWER_S_PER_KM: readonly (readonly [number, number])[] = [[27, 8.9], [28, 8.9], [30, 0], [85, 0]];

/** Result age: up to 6 weeks normal, 6–12 weeks warn, older = stale. [CHOSEN] spec 7.2 */
export const RESULT_AGE = {
  warnAfterDays: 42,
  staleAfterDays: 84,
} as const;

/** VDOT update (spec 7.5): a higher result moves the VDOT by at most `maxRaise`, and not within `minDaysBeforeRaise` of the last change; a lower one within `noise` is ignored. [CHOSEN] */
export const VDOT_UPDATE = {
  maxRaise: 2,
  minDaysBeforeRaise: 21,
  noise: 1,
} as const;

// ---- Plan generation (spec 7.3, 7.4; Plan 2a). D2x = decision D2 row x in the Plan 2a file, approved 2026-12-11, provisional. ----

/**
 * Race date 12–26 weeks out; fewer than 4 leftover days before week 1 form week 0. spec 7.2, 7.3
 * [DANIELS p300–309, p334–335: 12 weeks = Phases II–IV at ≥ 4 weeks each; 26 = the 4-week-cycle plan]
 */
export const PLAN_WEEKS = {
  minDaysOut: 84,
  maxDaysOut: 182,
  /** Leftover days below this become week 0; from this they are week 1. */
  partialWeekMinDays: 4,
} as const;

/**
 * Weekly volume (FM; HM uses HM_VOLUME). Peak caps by runs/week are ours and only limit growth: a runner above the cap keeps
 * their km (owner Q-a1, 2026-12-14). `stepMaxKm` is the book's and never limits: 1.6 km × 7 runs is 11.2 km. [DANIELS p85, p302 staircase every 4 weeks; rest CHOSEN] spec 7.3
 */
export const VOLUME = {
  stepEveryWeeks: 4,
  stepKmPerRun: 1.6,
  stepMaxKm: 16,
  stepMaxFraction: 0.1,
  peakCapKm: { 3: 45, 4: 65, 5: 85, 6: 110 },
} as const;

/**
 * HM weekly volume (owner 2026-12-14): keep the runner's km, +1.6 km a run (≤ 16 km) every 4 weeks through Phase II
 * only when starting at ≤ 80 km; no cap by runs/week, no 10% step limit. `maxKm` is the book's 129 km and is never reached: the
 * highest stepped level is 113 km (80 km, 7 runs), and a runner above 80 km keeps their km. [DANIELS p301–302] spec 7.3
 */
export const HM_VOLUME = { stepMaxStartKm: 80, maxKm: 129 } as const;

/** Long-run caps; HM: 25% of the week and 120 min (150 in Phase I, p301), no 110% rule: not in Ch.13 (owner 2026-12-21). [DANIELS Ch.4, Ch.13 p303; OTHER Frandsen et al. BJSM 2025 for the 110% rule; 6-week window as the create-plan input, owner 2026-12-15; 150 min only where the plan's table prints the long run, p322–374, owner 2026-12-20] spec 7.3 */
export const LONG_RUN = {
  hm: { maxShare: 0.25, maxMinutes: 120, phaseIMaxMinutes: 150 },
  splitWeekKm: 64,
  maxShareBelowSplit: 0.3,
  maxShareFromSplit: 0.25,
  /** FM plans whose tables print the long runs (Tables 14.3, 14.4, 14.7–14.9): only `maxMinutes` caps them, no share of the week and no 110%. */
  printedPlans: ['2Q', 'cycle4', 'final12', 'final18', 'final18Time'] as readonly string[],
  /** Time cap at the slow end of E. */
  maxMinutes: 150,
  maxOfRecentLongest: 1.1,
  recentDays: 42,
  /** Round down to 0.5 km (D2h). */
  roundKm: 0.5,
} as const;

/**
 * Fast portion of one quality session where the app sizes it (HM, FM 5-week cycle before its last 3 weeks); sessions printed in the FM tables stand as printed (owner 2026-12-20). M: 30% of a week under 64 km, else min(20%, 29 km); always ≤ 110 min.
 * T: ≤ 10% and ≤ 24 km; a continuous T run ≤ 20 min (about 20 in the book, p91–93); T reps rest 1 min per 5 min of rep (p354). No "≥ 80% easy" rule: not in the book (owner 2026-12-14).
 * [DANIELS Fig 4.1, p88, p354; floors CHOSEN] spec 7.3
 */
export const QUALITY_LIMITS = {
  M: { share: 0.2, maxKm: 29, maxMinutes: 110, belowSplitShare: 0.3, splitWeekKm: 64 },
  T: { share: 0.1, maxKm: 24, maxContinuousMinutes: 20, repMinutesPerRestMinute: 5 },
  I: { share: 0.08, maxKm: 10 },
  R: { share: 0.05, maxKm: 8 },
  floorKm: { T: 3, I: 2.4, R: 1.6 },
} as const;

/** HM Q per week, the long-run-day code counting when it holds M or T; over it, or when the hard sessions of a full week are longer than its km, the earliest Q besides the long-run day's becomes an E day (CHOSEN, owner 2026-12-21). [DANIELS Ch.13 Tables 13.1–13.3] spec 7.3 */
export const HM_Q_PER_WEEK = { max: 3, threeRuns: 2 } as const;

/**
 * Rep length by pace: the long rep unless it takes longer than the book's cap, then the short one. R jogs the rep
 * distance; I jogs for the rep time at most. [DANIELS Fig 4.1 rep caps I 5 min, R 2 min; Table 5.2 blanks] spec 7.3
 */
export const REP_CAPS = {
  I: { maxS: 300, longM: 1000, shortM: 400 },
  R: { maxS: 120, longM: 400, shortM: 200 },
} as const;

/** `validatePlan`: the sessions of a full week may pass its km by this much, the rounding of a week and of the jogs in it. [CHOSEN; owner 2026-12-21] */
export const WEEK_KM_TOLERANCE = 1;
/** The same for a 5-week cycle week the app sizes that has no E run: its hard sessions alone pass the km by at most 1.3 km (measured, only above VDOT 75), and no rule says which one gives way. [CHOSEN] */
export const CYCLE5_HARD_WEEK_KM_TOLERANCE = 1.5;
/**
 * The same for an FM calendar week without an E run that holds sessions of the next book week, whose km the table gives to the week
 * after: its hard sessions pass the week's km by at most 6.7 km in the 5-week cycle (its last sized week meets the first printed one) and 4.0 km in the
 * other plans (measured, a search for the largest over the input range). [CHOSEN]
 */
export const FM_NEXT_BOOK_WEEK_KM_TOLERANCE = { cycle5: 7, other: 4 } as const;

/** Shortest E run: 30 min at the slow E pace, rounded up to 0.5 km. [DANIELS p83 Fig 4.1] spec 7.3 */
export const EASY = { minMinutes: 30, roundKm: 0.5 } as const;

/**
 * Warm-up and cool-down of a quality session, each, in minutes at the slow E pace (rounded up to 0.5 km). E runs,
 * long runs and E + strides get none (owner 2026-12-14). [CHOSEN within the book's sessions, DANIELS p303] spec 7.3
 */
export const WARMUP_MINUTES = 10;

/** Our own session templates (D2d, i–t). Strides: 6 (10 in HM Phase I) × 20 s, 1 min rest between (p316, p320); HM 15 s (HM_SESSIONS). [DANIELS p300–302, p320, p355 strides; T cruise reps Fig 4.1, p303; rest CHOSEN] spec 7.3 */
export const SESSION_TEMPLATES = {
  strides: { count: 6, phaseICount: 10, durationS: 20, restS: 60 },
  /** T cruise reps; `restS`: the least rest (1 min per 5 min of the rep, `tRestS`). */
  T: { continuousRoundKm: 0.5, repM: 1600, restS: 60 },
  /** An E run is never longer than that week's long run; the excess km are not run (Week.km stays the planned km). (owner 2026-12-11) */
  easyMaxOfLongRun: 1,
  easyRoundKm: 0.5,
  /** Week 0: strides from the 3rd E run on. */
  week0StridesFromRun: 3,
} as const;

/**
 * HM session sizes (Plan 2d, 2d-b): one code per book cell, its printed shape, rests and fixed amounts. From a 48 km peak
 * (the book's bar for Phase II, p300) the `printedCodes` run as printed where the week has room (owner 2026-12-21); else a
 * printed amount is a maximum the zone caps (T 10%, I 8% / 10 km, R 5%, continuous T 20 min) cut. Rep counts the cell
 * leaves open fill the zone cap; "repeated 3200 / 1600 T + 4 × 200 R" runs ≥ 6 km of T within the cap (p303; p308's half
 * amounts are for Phase IV). M day ≤ 10% and ≥ 6 km (p303); last long run ≤ 20% and 110 min (wk 22); H: I-effort reps by time, total ≤
 * the time of min(10 km, 8%) at 5K race pace (p306), rep / jog by cell. TIR, ET, T10: printed reps, the last dropped to
 * fit the T cap; T5 (wk 22): as many 5-min reps as fit it. Strides 15 s (p300 10–15 s), in Phase I with 45 s rest (p300). A part of a combo needs T ≥ 1.6 km, I ≥ 1 km, R ≥ 0.8 km (owner
 * 2026-12-14). EMT keeps ≥ 10 min E before its M as a warm-up.
 * [DANIELS Ch.13 p300–311; EMT 10-min E, combo floors, caps cutting printed amounts CHOSEN] spec 7.3
 */
export const HM_SESSIONS = {
  printedFromPeakKm: 48,
  printedCodes: ['T56R', 'T20R6', 'T20R4', 'MTM', 'TET', 'ET', 'EMT', 'TIR', 'M60', 'T10', 'E90', 'T1600x3'],
  /** Most fast running the tables print in one session: T 4 × 10 min (wk 19), M 60 min (wk 19, 22), I 3 × 3 min, R 3 × 400 m or 6 × 200 m. */
  printedMax: { tS: 2400, mS: 3600, iS: 540, rKm: 1.2 },
  mDay: { share: 0.1, minKm: 6 },
  lastLong: { share: 0.2, maxMinutes: 110 },
  l90: { minutes: 90 },
  h: { share: 0.08, maxKm: 10, repJogS: { H2: [120, 60], H3: [180, 120], H4: [240, 180], H5: [300, 240] } },
  i1000: { repM: 1000, jogS: 180 },
  t: { rep1600RestS: 60, rep3200RestS: 120, cruiseMinutes: 20, t56Km: { min: 5, max: 6 }, repeatMinKm: 6 },
  combo: { tShare: 1 / 2, rRepM: 200, rReps: { short: 4, long: 6 }, floorKm: { T: 1.6, I: 1, R: 0.8 } },
  rSet: { setM: 800 },
  tir: { reps: 3, tRepS: 300, tRestS: 60, iRepS: 180, iJogS: 120, rRepM: 400 },
  mtm: { eMinutes: 10, tMinutes: 5, mMinutes: 60 },
  tet: { eMinutes: 60, reps: 2, repMaxS: 600 },
  et: { eMinutes: 60, tMinutes: [20, 10, 5], eBetweenMinutes: 5 },
  emt: { eMinutes: 45, mMinutes: 30, tMinutes: 20 },
  t5: { repS: 300 },
  t10: { reps: [[600, 2, 120], [300, 2, 60]] },
  m60: { minutes: 60 },
  e90: { minutes: 90 },
  raceT: { repM: 1600, reps: 3, restS: 120 },
  stridesS: 15,
  phaseIStridesRestS: 45,
} as const;

/** Rest days of an HM week as offsets from the long-run day, wrapping within the week (D2r). [CHOSEN] spec 7.3 scheduling rules */
export const DAY_PATTERN = {
  restOrder: [1, 5, 3, 6, 2, 4],
} as const;

/** Goal label thresholds: gap = VDOT_goal − VDOT_now. [CHOSEN] spec 7.4 */
export const GOAL_GAP = {
  achievableDivisor: 6,
  ambitiousDivisor: 4,
  lowVdot: 40,
  lowVdotFactor: 1.5,
  fmOverPredictPeakKm: 60,
} as const;

/** Block / warn minimums. [CHOSEN; HM fewRuns and noPhaseI DANIELS p300, p303] spec 7.4 */
export const MINIMUMS = {
  /** fewRuns: the book's HM plan has 5+ runs; noPhaseI: a plan of ≤ 18 weeks has no Phase I, fine only from 5 runs, 48 km and 4 weeks of consistent running. */
  HM: { blockKm: 10, warnKm: 20, warnPeakKm: 30, fewRunsBelow: 5, noPhaseIMaxWeeks: 18, noPhaseIRuns: 5, noPhaseIKm: 48, noPhaseIConsistent: ['4-5', '6+'] },
  FM: { blockKm: 20, warnKm: 40, warnPeakKm: 50, warnRuns: 3 },
} as const;

/**
 * Create-plan input bounds (D2v). [CHOSEN] Longest run ≥ 5 km: the plans need a runner who already runs 5K (spec 7.2),
 * and below 5 km FM's 110% long-run cap never grows past the 0.5 km rounding.
 */
export const PLAN_INPUT_LIMITS = {
  kmPerWeek: { min: 0, max: 200 },
  longestRunKm: { min: 5, max: 50 },
  /** Longest run in minutes, FM profile (Q-e1) [CHOSEN: about the span of the km bounds at E pace]. */
  longestRunMin: { min: 20, max: 300 },
  /** Create-plan form (spec 5, M1 step 4). HM 7: the book's tables run every day, "6 or 7 days if possible" (p301; owner 2026-12-21). */
  runsPerWeek: { min: 3, max: { HM: 7, FM: 6 } },
} as const;

/** A session of an HM week: a code from `hmSession`, E minutes (a number, at E slow), or the race. */
export type HmDayCode = import('./plan/hm/sessions').HmCode | number | 'race';
/**
 * One native HM week. `fromLong`: [days after the long-run day, code], the long-run-day code first at 0.
 * `fromRace`: [days before the race, code] for weeks 22–24. Strides: Phase I `strides` (count on that many E days);
 * weeks 7–21 `stridesOn` [days after the long-run day, count] as the tables mark them, on the nearest E run when that
 * day has none. [DANIELS Ch.13] spec 7.3
 */
export type HmWeekSpec = {
  phase: 'I' | 'II' | 'III' | 'IV';
  fromLong: [offset: number, code: import('./plan/hm/sessions').HmCode][];
  fromRace?: [daysBefore: number, code: HmDayCode][];
  strides?: { count: number; days: number };
  stridesOn?: [offset: number, count: number][];
};

type Code = import('./plan/hm/sessions').HmCode;
const phaseI = (): HmWeekSpec => ({ phase: 'I', fromLong: [[0, 'L']], strides: { count: 10, days: 3 } });
const wk = (phase: 'II' | 'III' | 'IV', fromLong: [number, Code][], stridesOn: [number, number][]): HmWeekSpec => ({ phase, fromLong, stridesOn });

/**
 * The 24 native weeks of the HM plan, one code per book cell. Phase I: E and long runs with 10 strides (p300–302);
 * II: Table 13.1; III: Table 13.2; IV: Table 13.3, the last 3 weeks by days before the race (p308–311).
 * [DANIELS Ch.13 p300–311, Tables 13.1–13.3] spec 7.3
 */
export const HM_WEEKS: Record<number, HmWeekSpec> = {
  1: phaseI(), 2: phaseI(), 3: phaseI(), 4: phaseI(), 5: phaseI(), 6: phaseI(),
  7: wk('II', [[0, 'L'], [2, 'Rset'], [5, 'TR1']], [[6, 6]]),
  8: wk('II', [[0, 'L'], [2, 'R200'], [5, 'T3200R']], []),
  9: wk('II', [[0, 'M'], [3, 'Rset'], [6, 'T56R']], []),
  10: wk('II', [[0, 'L90'], [2, 'R400'], [5, 'RTR']], [[6, 6]]),
  11: wk('II', [[0, 'L'], [2, 'Rset'], [5, 'T3200R']], [[6, 6]]),
  12: wk('II', [[0, 'M'], [2, 'R200'], [5, 'TR1']], []),
  13: wk('III', [[0, 'L'], [3, 'H3'], [4, 'T1600']], [[1, 6], [6, 6]]),
  14: wk('III', [[0, 'M'], [3, 'I1000'], [4, 'T20R6']], [[1, 6], [6, 6]]),
  15: wk('III', [[0, 'L'], [3, 'H4'], [4, 'T3200']], [[1, 6], [5, 6]]),
  16: wk('III', [[0, 'M'], [3, 'H2'], [4, 'T20R6']], [[1, 6], [6, 6]]),
  17: wk('III', [[0, 'L'], [3, 'I1000'], [4, 'T1600R']], [[1, 6], [6, 6]]),
  18: wk('III', [[0, 'M'], [3, 'H5'], [4, 'T20R4']], [[1, 6]]),
  19: wk('IV', [[0, 'MTM'], [4, 'TET']], [[1, 8], [5, 6]]),
  20: wk('IV', [[0, 'L'], [4, 'ET']], [[1, 8], [5, 6]]),
  21: wk('IV', [[0, 'EMT'], [4, 'TIR']], [[1, 8]]),
  22: { phase: 'IV', fromLong: [], fromRace: [[20, 'L22'], [17, 'T5'], [14, 'M60']] },
  23: { phase: 'IV', fromLong: [], fromRace: [[10, 'T10'], [7, 'E90']] },
  24: { phase: 'IV', fromLong: [], fromRace: [[6, 45], [5, 45], [4, 'T1600x3'], [3, 40], [2, 30], [1, 30], [0, 'race']] },
};

/**
 * Fitting the 24 native weeks to a 12–26 week plan: from 18 weeks, II–IV keep 6 each and Phase I takes the rest
 * (more base running); below 18, Phase I goes and II, III, IV give up weeks in turn (II first), ≥ 4 each, each
 * keeping its last native weeks. [DANIELS p300, p303, p306, p309; order CHOSEN] spec 7.3
 */
export const HM_FIT = { phaseWeeks: 6 } as const;

/**
 * HM plan by runs/week (owner 3–4 runs rule): 3 runs keep the long-run-day code and the week's T-type code; 4 runs
 * move Phase III's +4 code to +5; race week with fewer than 6 runs keeps T and the race, then E days in
 * `raceWeekEasyOrder` (days before the race); with 3–4 runs only 30 min E on the `raceWeekFew` days before the race, so no two
 * runs stand on consecutive days [CHOSEN; owner 2026-12-21]. Week 23 = 85% of the peak. The last long run (week 22) is on the long-run
 * day ≥ 20 days before the race (Table 13.3); weeks 1–21 count back from it. No strides from week 22 on, also not on an E
 * run that stands for a Q (p310). [CHOSEN; DANIELS Ch.13 table order] spec 7.3
 */
export const HM_RUNS = {
  tTypeCodes: ['TR1', 'T3200R', 'T56R', 'RTR', 'T1600', 'T3200', 'T1600R', 'T20R6', 'T20R4', 'TET', 'ET', 'TIR', 'T5', 'T10', 'T1600x3'],
  raceAnchorCodes: ['L22', 'E90'],
  plainLongCodes: ['L', 'L90', 'L22', 'E90'],
  phaseIIIFourRunsShift: { from: 4, to: 5 },
  raceWeekEasyOrder: [6, 5, 3, 1, 2],
  raceWeekFew: { maxRuns: 4, min: 30, sundayRace: [3, 1], otherRace: [2] },
  week23Share: 0.85,
  noStridesFromWeek: 22,
  lastLongMinDaysBeforeRace: 20,
} as const;

/**
 * FM 2Q program (Daniels Table 14.3): at most 2 Q a week, 18 native weeks, 1 mile = 1.609 km, training VDOT offset by weeks to race
 * ([from weeks-to-race, offset]: 18–13 −2, 12–7 −1, 6–1 0), Q2 three days after Q1, 6 × 20 s strides on the E days
 * Q1 + 1 and Q1 + 6 (none from week 2), race-week runs kept in `raceWeekKeep` order (days before race; order CHOSEN),
 * the last Q1 (book week 2) on the long-run day, the last one at least 14 days before the race (CHOSEN, owner 2026-12-21), the band's
 * race-week Q2 cell on day 5, `taper` label from week 2 (CHOSEN).
 * [DANIELS p319–334; offsets p321; strides p320] spec 7.3
 */
export const FM_2Q = {
  maxQPerWeek: 2,
  nativeWeeks: 18,
  mileKm: 1.609,
  vdotOffset: [[13, -2], [7, -1], [1, 0]],
  q2AfterQ1Days: 3,
  lastQ1MinDaysBeforeRace: 14,
  strides: { count: 6, durationS: 20, q1Offsets: [1, 6], noneFromWeek: 2 },
  raceWeekKeep: [7, 5, 6, 4, 3, 1, 2],
  raceWeekQ2Day: 5,
  taperFromWeek: 2,
} as const;

/**
 * FM 4-week cycle (Daniels Table 14.4): 26 native weeks, every 4th week (26, 22, …, 2) E only, with strides on 2 days
 * but none in week 2 (the `noQWeeks`, fixed by weeks to race), training VDOT offset by weeks to race ([from, offset]: 26–19 −3, 18–11 −2,
 * 10–1 −1; never the race VDOT). Everything else (Q2 spacing, strides, race-week days) is FM_2Q. [DANIELS p334–337] spec 7.3
 */
export const FM_CYCLE4 = {
  nativeWeeks: 26,
  vdotOffset: [[19, -3], [11, -2], [1, -1]],
  noQWeeks: [26, 22, 18, 14, 10, 6, 2],
} as const;

/**
 * FM Final 12 weeks (Daniels Table 14.9): 12 native weeks, two Q a week, one band for any P, training at VDOT now
 * (no offset). Wk 12 P = 0.9 (printed 0.8–1.0) and wk 2 P = 0.7 (not printed) are CHOSEN. [DANIELS p371–374]
 */
export const FM_FINAL12 = {
  nativeWeeks: 12,
  vdotOffset: [[1, 0]],
} as const;

/**
 * FM Final 18 weeks (Daniels Tables 14.7 km and 14.8 time): 18 native weeks, one or two sessions a week, no bands.
 * Training at VDOT now (no offset). Week 1…17 fractions of P as printed; wk 17 "0.6–0.7" → 0.65 is CHOSEN. [DANIELS p359–368]
 */
export const FM_FINAL18 = {
  nativeWeeks: 18,
  vdotOffset: [[1, 0]],
  fractions: [0.8, 0.9, 0.8, 0.9, 1, 0.8, 1, 0.9, 0.9, 0.8, 0.9, 0.8, 1, 0.9, 0.8, 0.7, 0.65],
} as const;

/**
 * FM 5-week cycle (Daniels Table 14.5): by cycle week 1–5 the long-run day holds L or M, long-run day + 3 a T session
 * (FM_2Q.q2AfterQ1Days), + 4 R, I or I + R; strides on + 1 and + 6, `strides` = the printed counts of each cycle week. Sizes come from the zone limits (the table prints none); the last 3 weeks
 * are 2Q's weeks 3–1, no strides. Repeatable, no base weeks, VDOT now (CHOSEN). [DANIELS p355–356]
 */
export const FM_CYCLE5 = {
  longDay: ['L', 'M', 'L', 'M', 'L'],
  fast: ['R', 'R', 'I', 'R', 'IR'],
  fastOffset: 4,
  strides: [[8, 6], [6, 8], [8, 6], [6, 8], [8, 8]],
  tailWeeks: 3,
  /** L/M day + T + R/I: the M weeks hold 3 Q (owner 2026-12-14: book over the FM 2-Q rule). */
  maxQPerWeek: 3,
  /** The M run is the week's M limit in 0.5 km steps (CHOSEN, as D2h). */
  mRoundKm: 0.5,
} as const;

/**
 * FM Basic plan for new runners (Daniels Table 14.2): 18 native weeks, sessions A–E by minutes with run/walk, two Q from week 9.
 * Walk pace 6 km/h and the 6th run are CHOSEN; the book gives neither. The 6th run repeats A or B in weeks 18–10 while they have walks,
 * and is 30 min E elsewhere. Strides 20 s with 1 min walk. [DANIELS p316–319]
 */
export const BASIC = {
  nativeWeeks: 18, walkKmh: 6, strideS: 20, strideWalkS: 60, sixthRunMin: 30, qFromWeek: 9,
  /** Weeks 13–12: A, C ("repeat A") and E all hold T [DANIELS p317–318] — book over the FM 2-Q rule, as FM_CYCLE5. */
  maxQPerWeek: 3,
  /** Race-week days kept with ≤ 4 runs, first `runs` taken: no two runs on consecutive days (CHOSEN; book p319 lists all 7). */
  raceWeekKeepFew: [5, 7, 3, 1],
  /** Day after the long-run day of sessions A–E (CHOSEN); week 10 ends a day early so week 9's Q1 follows a rest day. */
  days: { A: 1, B: 2, C: 3, D: 5, E: 6 },
  daysWeek10: { A: 1, B: 2, C: 3, D: 4, E: 5 },
  /** Sessions run by runs/week (CHOSEN; book p315: 3 runs A, C, E; 4 adds B; 5–6 all five). */
  letters: { 3: ['A', 'C', 'E'], 4: ['A', 'B', 'C', 'E'], 5: ['A', 'B', 'C', 'D', 'E'], 6: ['A', 'B', 'C', 'D', 'E'] },
  /** Plans over 18 weeks repeat book weeks 16, 17, 18 going back from week 19 (D8). */
  repeatWeeks: [16, 17, 18],
} as const;

/**
 * FM plan suggestion (spec 7.3, Plan 2e-e): offered when runs ≥ `minRuns` (2Q, 4-week, 5-week, Final 12 — D9; Final 18
 * by time, owner 2026-12-16: with fewer runs the weeks stay well below the runner's km),
 * consistent ≥ 6 weeks (2Q) or ≥ 4 weeks (4-week, Final 12), Final 18 at ≥ 125 km/week and a long run ≥ 120 min
 * [DANIELS p357–358, p364], Final 12 with 12–17 weeks; default Basic below 40 km/week, the 4-week cycle with 19–26
 * weeks, 2Q with 12–18 weeks. Windows are weeks to race, both ends included. [CHOSEN; book p319, p357–358]
 * `steadyFromKm`: from here a runner steady for 4–5 weeks gets the 4-week cycle, not Basic, at any number of weeks. [CHOSEN; owner 2026-12-21]
 */
export const FM_SUGGEST = {
  minRuns: 5,
  consistent2Q: '6+',
  consistentOther: '4-5',
  final18: { km: 125, longMin: 120 },
  final12Weeks: [12, 17],
  basicBelowKm: 40,
  steadyFromKm: 60,
  cycle4Weeks: [19, 26],
  twoQWeeks: [12, 18],
} as const;

/** Screen names only: easy running around the fast part is a warm-up / cool-down below this, a plain easy run from it. [CHOSEN; owner 2026-12-17] */
export const WARM_UP_BELOW_KM = 4;

/** Apple Health sync (spec 7.6). [CHOSEN; dates below] */
export const RUN_SYNC = {
  /** Two workouts are one run when they overlap by more than this share of the shorter one. [CHOSEN; owner 2026-12-19] */
  sameRunOverlap: 0.5,
  /** Of two copies of one run, one with more than this many times the km of the other always stays. [CHOSEN 2026-12-21; "twice as long" is the owner's, the measure in km is not] */
  longerCopy: 2,
  /** A shorter run is never tied to a session by itself. [CHOSEN; owner 2026-12-21] */
  minTiedM: 500,
} as const;
