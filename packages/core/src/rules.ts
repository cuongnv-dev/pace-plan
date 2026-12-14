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
 * its table keeps ~8.4 s up to VDOT 47 and drops to ~6 s by 52. [DANIELS p136 + Table 5.2 fit 2026-12-14, max error 1.7 s/km]
 */
export const R_GAP_S_PER_400M: readonly (readonly [number, number])[] = [[30, 8.4], [47, 8.4], [52, 6.2], [85, 6.2]];

/** Result age: up to 6 weeks normal, 6–12 weeks warn, older = stale. [CHOSEN] spec 7.2 */
export const RESULT_AGE = {
  warnAfterDays: 42,
  staleAfterDays: 84,
} as const;

// ---- Plan generation (spec 7.3, 7.4; Plan 2a). D2x = decision D2 row x in the Plan 2a file, approved 2026-12-11, provisional. ----

/**
 * Race date 12–26 weeks out; fewer than 4 leftover days before the first Monday form week 0. spec 7.2, 7.3
 * [DANIELS p300–309, p334–335: 12 weeks = Phases II–IV at ≥ 4 weeks each; 26 = the 4-week-cycle plan]
 */
export const PLAN_WEEKS = {
  minDaysOut: 84,
  maxDaysOut: 182,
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

/**
 * Weekly volume (FM; HM uses HM_VOLUME). Peak caps by runs/week are ours.
 * [DANIELS p85, p302 staircase every 4 weeks; Ch.16 recovery week; rest CHOSEN] spec 7.3
 */
export const VOLUME = {
  stepEveryWeeks: 4,
  stepKmPerRun: 1.6,
  stepMaxKm: 16,
  stepMaxFraction: 0.1,
  peakCapKm: { 3: 45, 4: 65, 5: 85, 6: 110 },
  /** Every 4th week has no Q, km unchanged (D2e, D2y). */
  recoveryEvery: 4,
  /** Low base: current km < 50% of the runs/week peak cap → move weeks into Phase I (owner 2026-12-12). */
  lowBaseFraction: 0.5,
  lowBaseMinPhaseI: { HM: 4, FM: 6 },
  minPhaseIII: 2,
} as const;

/**
 * HM weekly volume (owner 2026-12-14): keep the runner's km, +1.6 km a run (≤ 16 km) every 4 weeks through Phase II
 * only when starting at ≤ 80 km, never above 129 km; no cap by runs/week, no 10% step limit. [DANIELS p301–302] spec 7.3
 */
export const HM_VOLUME = { stepMaxStartKm: 80, maxKm: 129 } as const;

/** Long-run caps; HM: 25% of the week and 120 min (Ch.13). [DANIELS Ch.4, Ch.13 p303; OTHER Frandsen et al. BJSM 2025 for the 110% / 30 days rule] spec 7.3 */
export const LONG_RUN = {
  hm: { maxShare: 0.25, maxMinutes: 120 },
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
 * Fast portion of one quality session. M: 30% of a week under 64 km, else min(20%, 29 km); always ≤ 110 min.
 * T: ≤ 10% and ≤ 24 km; a continuous T run ≤ 20 min. No "≥ 80% easy" rule: not in the book (owner 2026-12-14).
 * [DANIELS Fig 4.1, p88, p354; floors CHOSEN] spec 7.3
 */
export const QUALITY_LIMITS = {
  M: { share: 0.2, maxKm: 29, maxMinutes: 110, belowSplitShare: 0.3, splitWeekKm: 64 },
  T: { share: 0.1, maxKm: 24, maxContinuousMinutes: 20 },
  I: { share: 0.08, maxKm: 10 },
  R: { share: 0.05, maxKm: 8 },
  floorKm: { T: 3, I: 2.4, R: 1.6 },
} as const;

/**
 * FM Q types per phase, Q1 then Q2 (D2q); FM Q2 is the long run with M. (HM: HM_WEEKS.)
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

/** HM Q per week, the long-run-day code counting when it holds M or T. [DANIELS Ch.13 Tables 13.1–13.3] spec 7.3 */
export const HM_Q_PER_WEEK = { max: 3, threeRuns: 2 } as const;

/** After a race, 1 E day per 3 km raced before the next Q. No automatic mid-plan test (owner 2026-12-14). [DANIELS p309, p320, p354] spec 7.3 */
export const RACE_RECOVERY = { kmPerEasyDay: 3 } as const;

/**
 * Rep length by pace: the long rep unless it takes longer than the book's cap, then the short one. R jogs the rep
 * distance; I jogs for the rep time at most. [DANIELS Fig 4.1 rep caps I 5 min, R 2 min; Table 5.2 blanks] spec 7.3
 */
export const REP_CAPS = {
  I: { maxS: 300, longM: 1000, shortM: 400 },
  R: { maxS: 120, longM: 400, shortM: 200 },
} as const;

/** Shortest E run: 30 min at the slow E pace, rounded up to 0.5 km. [DANIELS p83 Fig 4.1] spec 7.3 */
export const EASY = { minMinutes: 30, roundKm: 0.5 } as const;

/**
 * Warm-up and cool-down of a quality session, each, in minutes at the slow E pace (rounded up to 0.5 km). E runs,
 * long runs and E + strides get none (owner 2026-12-14). [CHOSEN within the book's sessions, DANIELS p303] spec 7.3
 */
export const WARMUP_MINUTES = 10;

/** Our own session templates (D2d, i–t). Strides: 6 (10 in HM Phase I) × 20 s. [DANIELS p300–302, p320, p355 strides; T cruise reps Fig 4.1, p303; rest CHOSEN] spec 7.3 */
export const SESSION_TEMPLATES = {
  strides: { count: 6, phaseICount: 10, durationS: 20 },
  /** T cruise reps: 1 min rest per 5–6 min of T. */
  T: { continuousRoundKm: 0.5, repM: 1600, restS: 60 },
  fmLongM: { III: 0.25, IV: 0.4, splitAboveKm: 8, gapM: 1000, startShare: 0.3, startRoundKm: 0.5 },
  taperQShare: 0.5,
  raceWeekQDaysBefore: 4,
  /** An E run is never longer than that week's long run; the excess km are not run (Week.km stays the planned km). (owner 2026-12-11) */
  easyMaxOfLongRun: 1,
  easyRoundKm: 0.5,
  /** Week 0: strides from the 3rd E run on. */
  week0StridesFromRun: 3,
  /** Phase I longer than 3 weeks: strides on 3 E runs a week. */
  phaseIStrides: { runs: 3, minPhaseIWeeks: 4 },
} as const;

/**
 * HM session sizes (Plan 2d, 2d-b): one code per book cell, its printed shape, rests and fixed amounts; a printed amount
 * is a maximum the zone caps (T 10%, I 8% / 10 km, R 5%, continuous T 20 min) cut, since the app checks them on every
 * session. Rep counts the cell leaves open fill the zone cap; "repeated 3200 / 1600 T + 4 × 200 R" uses ½ the T cap
 * (p308). M day ≤ 10% and ≥ 6 km (p303); last long run ≤ 20% and 110 min (wk 22); H: I-effort reps by time, total ≤
 * the time of min(10 km, 8%) at 5K race pace (p306), rep / jog by cell. TIR, ET, T10: printed reps, the last dropped to
 * fit the T cap. Strides 15 s (p300 10–15 s). A part of a combo needs T ≥ 1.6 km, I ≥ 1 km, R ≥ 0.8 km (owner
 * 2026-12-14). EMT keeps ≥ 10 min E before its M as a warm-up.
 * [DANIELS Ch.13 p300–311; EMT 10-min E, combo floors, caps cutting printed amounts CHOSEN] spec 7.3
 */
export const HM_SESSIONS = {
  mDay: { share: 0.1, minKm: 6 },
  lastLong: { share: 0.2, maxMinutes: 110 },
  l90: { minutes: 90 },
  h: { share: 0.08, maxKm: 10, repJogS: { H2: [120, 60], H3: [180, 120], H4: [240, 180], H5: [300, 240] } },
  i1000: { repM: 1000, jogS: 180 },
  t: { rep1600RestS: 60, rep3200RestS: 120, cruiseMinutes: 20, t56MaxKm: 6 },
  combo: { tShare: 1 / 2, rRepM: 200, rReps: { short: 4, long: 6 }, floorKm: { T: 1.6, I: 1, R: 0.8 } },
  rSet: { setM: 800 },
  tir: { reps: 3, tRepS: 300, tRestS: 60, iRepS: 180, iJogS: 120, rRepM: 400 },
  mtm: { eMinutes: 10, tMinutes: 5, mMinutes: 60 },
  tet: { eMinutes: 60, repMaxS: 600 },
  et: { eMinutes: 60, tMinutes: [20, 10, 5], eBetweenMinutes: 5 },
  emt: { eMinutes: 45, mMinutes: 30, tMinutes: 20 },
  t5: { repMaxS: 300 },
  t10: { reps: [[600, 2, 120], [300, 2, 60]] },
  m60: { minutes: 60 },
  e90: { minutes: 90 },
  raceT: { repM: 1600, reps: 3, restS: 120 },
  stridesS: 15,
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

/** Block / warn minimums. [CHOSEN; HM fewRuns and noPhaseI DANIELS p300, p303] spec 7.4 */
export const MINIMUMS = {
  /** fewRuns: the book's HM plan has 5+ runs; noPhaseI: a plan of ≤ 18 weeks has no Phase I, fine only from 5 runs and 48 km. */
  HM: { blockKm: 10, warnKm: 20, warnPeakKm: 30, warnLongRunKm: 14, fewRunsBelow: 5, noPhaseIMaxWeeks: 18, noPhaseIRuns: 5, noPhaseIKm: 48 },
  FM: { blockKm: 20, warnKm: 40, warnPeakKm: 50, warnLongRunKm: 26, warnRuns: 3 },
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
 * `raceWeekEasyOrder` (days before the race). Week 23 = 85% of the peak. Week 21's EMT is ≥ 3 days before L22 (moved earlier if needed) and its TIR
 * never the day before L22 (owner 2026-12-14; the book has 7 days). [CHOSEN; DANIELS Ch.13 table order] spec 7.3
 */
export const HM_RUNS = {
  tTypeCodes: ['TR1', 'T3200R', 'T56R', 'RTR', 'T1600', 'T3200', 'T1600R', 'T20R6', 'T20R4', 'TET', 'ET', 'TIR', 'T5', 'T10', 'T1600x3'],
  raceAnchorCodes: ['L22', 'E90'],
  phaseIIIFourRunsShift: { from: 4, to: 5 },
  raceWeekEasyOrder: [6, 5, 3, 1, 2],
  week23Share: 0.85,
  week21: { emtDaysBeforeL22: 3 },
} as const;
