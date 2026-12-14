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
 * Accepted VDOT of a race result, both ends included; outside it the result is rejected
 * (the formula gives absurd values at walking speed or impossible paces). [CHOSEN] owner 2026-12-11, spec 7.2
 * min is 39 for now, not 25: below ~39 vdoto2's T/I/R/E paces leave the D1 method (8–29 s/km off at VDOT 30–33).
 * Owner 2026-12-11: block until the low-VDOT rule is read in Daniels' Running Formula, then lower to 25.
 */
export const VDOT_LIMITS = {
  min: 39,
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
 * its table keeps ~8.4 s up to VDOT 47 and drops to ~6 s by 52. [DANIELS p136 + Table 5.2 fit 2026-12-14, max error 1.7 s/km]
 */
export const R_GAP_S_PER_400M: readonly (readonly [number, number])[] = [[30, 8.4], [47, 8.4], [52, 6.2], [85, 6.2]];

/** Result age: up to 6 weeks normal, 6–12 weeks warn, older = stale. [CHOSEN] spec 7.2 */
export const RESULT_AGE = {
  warnAfterDays: 42,
  staleAfterDays: 84,
} as const;

// ---- Plan generation (spec 7.3, 7.4; Plan 2a). D2x = decision D2 row x in the Plan 2a file, approved 2026-12-11, provisional. ----

/** Race date 8–20 weeks out; fewer than 4 leftover days before the first Monday form week 0. [DANIELS Ch.10 base only; rest CHOSEN] spec 7.2, 7.3 */
export const PLAN_WEEKS = {
  minDaysOut: 56,
  maxDaysOut: 140,
  /** Leftover days below this become week 0; from this they are week 1. */
  partialWeekMinDays: 4,
} as const;

/** Priority number of each of the 24 weeks of an ideal season, per phase. [DANIELS Ch.10, Fig. 10.2] */
export const PHASE_PRIORITY = {
  I: [1, 2, 3, 13, 21, 23],
  II: [10, 11, 12, 18, 19, 20],
  III: [7, 8, 9, 14, 15, 16],
  IV: [4, 5, 6, 17, 22, 24],
} as const;

/**
 * Taper length and km as % of the peak week, race excluded. [CHOSEN] spec 7.3
 * weeks: [minN, weeks] checked in order (D2a, fits the spec table and covers odd N).
 * percent: from the first taper week to race week; a shorter taper uses the last entries.
 */
export const TAPER = {
  weeks: {
    HM: [
      [20, 2],
      [0, 1],
    ],
    FM: [
      [20, 3],
      [10, 2],
      [0, 1],
    ],
  },
  percent: { HM: [0.85, 0.6], FM: [0.85, 0.75, 0.5] },
} as const;

/** Weekly volume. [DANIELS Ch.2/4 staircase; Ch.16 recovery week; rest CHOSEN] spec 7.3 */
export const VOLUME = {
  stepEveryWeeks: 3,
  stepKmPerRun: 1.6,
  stepMaxKm: 16,
  stepMaxFraction: 0.1,
  /** A week ≤ 110% of the highest of the previous 3 weeks. */
  maxRise: 1.1,
  riseLookbackWeeks: 3,
  peakCapKm: { 3: 45, 4: 65, 5: 85, 6: 110 },
  /** Every 4th week has no Q, km unchanged (D2e, D2y). */
  recoveryEvery: 4,
  /** Test week km = 80% of the week before (D2f; spec 80–85%). */
  testWeekFraction: 0.8,
  /** Low base: current km < 50% of the runs/week peak cap → move weeks into Phase I (owner 2026-12-12). */
  lowBaseFraction: 0.5,
  lowBaseMinPhaseI: { HM: 4, FM: 6 },
  minPhaseIII: 2,
} as const;

/** Long-run caps. [DANIELS Ch.4; OTHER Frandsen et al. BJSM 2025 for the 110% / 30 days rule] spec 7.3 */
export const LONG_RUN = {
  splitWeekKm: 64,
  maxShareBelowSplit: 0.3,
  maxShareFromSplit: 0.25,
  /** Time cap at the slow end of E. */
  maxMinutes: 150,
  maxOfRecentLongest: 1.1,
  recentDays: 30,
  /** Round down to 0.5 km (D2h). */
  roundKm: 0.5,
} as const;

/**
 * Fast portion of one quality session, and the easy share of a week. [DANIELS Ch.4; floors CHOSEN] spec 7.3
 * ⚠ check in book (spec 15): M 110 min / 29 km (old edition 90 min / 26 km), split T 30 min, easy ≥ 80%.
 */
export const QUALITY_LIMITS = {
  M: { share: 0.2, maxKm: 29, maxMinutes: 110 },
  T: { share: 0.1, maxSplitMinutes: 30 },
  I: { share: 0.08, maxKm: 10 },
  R: { share: 0.05, maxKm: 8 },
  floorKm: { T: 3, I: 2.4, R: 1.6 },
  minEasyShare: 0.8,
} as const;

/**
 * Q types per phase, Q1 then Q2 (D2q); HM Phase IV Q2 is I at hmPhaseIVIShare, FM Q2 is the long run with M.
 * At most 2 Q a week. [DANIELS Ch.10: II mainly R, III mainly I plus T, IV mainly T, less I; max 2 Q Ch.10/16; order CHOSEN] spec 7.3
 */
export const PHASE_Q = {
  maxPerWeek: 2,
  zones: { II: ['R', 'R'], III: ['I', 'T'], IV: ['T', 'I'] },
} as const;

/** Quality sessions per week by runs/week and phase (taper 5–6 runs: 2, race week 1; D2p). [DANIELS Ch.10/16 max 2; split CHOSEN] spec 7.3 */
export const Q_PER_WEEK = {
  3: { I: 0, II: 1, III: 1, IV: 1, taper: 1 },
  4: { I: 0, II: 1, III: 2, IV: 2, taper: 1 },
  5: { I: 0, II: 2, III: 2, IV: 2, taper: 2 },
  6: { I: 0, II: 2, III: 2, IV: 2, taper: 2 },
} as const;

/** Mid-plan test race. [DANIELS Ch.10/15 races in Phases I–III, 1 E day per 3 km; rest CHOSEN] spec 7.3, D2w, D2x */
export const MID_TEST = {
  weekFraction: 0.5,
  minWeek: 4,
  /** Latest week = N − 5 (the minimum week wins when N − 5 < 4). */
  weeksBeforeRace: 5,
  /** FM from 14 weeks (half-marathon test): latest week = N − 6; FM under 14 weeks uses N − 5 (owner 2026-12-12). */
  fmWeeksBeforeRace: 6,
  fmHalfTestMinN: 14,
  distanceM: { HM: RACE_DISTANCE_M['10K'], fmLong: RACE_DISTANCE_M.HM, fmShort: RACE_DISTANCE_M['10K'] },
  kmPerRecoveryDay: 3,
} as const;

/** Our own session templates (D2d, i–t). [CHOSEN; R/I/T shapes follow DANIELS Ch.4 rep lengths, to check in the book] spec 7.3 */
export const SESSION_TEMPLATES = {
  warmupM: 2000,
  cooldownM: 2000,
  strides: { count: 6, durationS: 20 },
  R: { repM: 400, jogM: 400 },
  I: { repM: 1000, jogM: 400 },
  T: { continuousBelowKm: 4, continuousRoundKm: 0.5, repM: 2000, jogM: 400 },
  fmLongM: { III: 0.25, IV: 0.4, splitAboveKm: 8, gapM: 1000, startShare: 0.3, startRoundKm: 0.5 },
  /** Each T rep is 10 min at the creation T pace, as a distance rounded to 100 m (D2o). */
  hmLongT: { reps: 2, durationS: 600, jogM: 400, repRoundM: 100 },
  taperQShare: 0.5,
  hmPhaseIVIShare: 0.5,
  testLightQShare: 0.5,
  lightQDaysBeforeTest: 3,
  raceWeekQDaysBefore: 4,
  minEasyRunKm: 3,
  /** An E run is never longer than that week's long run; the excess km are not run (Week.km stays the planned km). (owner 2026-12-11) */
  easyMaxOfLongRun: 1,
  easyRoundKm: 0.5,
  /** Week 0: strides from the 3rd E run on. */
  week0StridesFromRun: 3,
  /** Phase I longer than 3 weeks: strides on 3 E runs a week. */
  phaseIStrides: { runs: 3, minPhaseIWeeks: 4 },
} as const;

/** Day layout as offsets from the long-run day, wrapping within the week (D2r). [CHOSEN] spec 7.3 scheduling rules */
export const DAY_PATTERN = {
  twoQ: [2, 4],
  oneQ: [3],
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

/** Block / warn minimums. [CHOSEN] spec 7.4 */
export const MINIMUMS = {
  HM: { blockKm: 10, warnKm: 20, warnPeakKm: 30, warnLongRunKm: 14 },
  FM: { blockKm: 20, shortPlanWeeks: 12, shortPlanBlockKm: 40, warnKm: 40, warnPeakKm: 50, warnLongRunKm: 26, warnRuns: 3 },
} as const;

/**
 * Create-plan input bounds (D2v). [CHOSEN] Longest run ≥ 5 km: the runner can run 5K without stopping (spec 7.2),
 * and below 5 km the 110% long-run cap never grows past the 0.5 km rounding.
 */
export const PLAN_INPUT_LIMITS = {
  kmPerWeek: { min: 0, max: 200 },
  longestRunKm: { min: 5, max: 50 },
  /** Create-plan form (spec 5.4). */
  runsPerWeek: { min: 3, max: 6 },
} as const;
