// Every training/product threshold lives here, each with its source label (spec section 7).

/** Accepted race result for VDOT. [CHOSEN] spec 7.2 */
export const RESULT_LIMITS = {
  minDistanceM: 1500,
  maxDistanceM: 42195,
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
 * Zone paces from VDOT (decision D1, provisional until checked in the book).
 * T, I and the E ends are fractions of VDOT: the pace whose VO2 cost is fraction × VDOT.
 * M is the predicted marathon race pace, R is I minus R_FASTER_THAN_I_S_PER_KM.
 */
export const ZONE_FRACTIONS = {
  /** [DANIELS Ch.4 83–88%; 0.88 matches a third-party check at VDOT 49.8] */
  T: 0.88,
  /** [DANIELS Ch.4 95–100%; 0.975 matches a third-party check at VDOT 49.8] */
  I: 0.975,
  /** [CHOSEN, fitted to vdoto2.com 2026-12-11 (9 results, VDOT 39–82, max error 0.8 s/km fast, 0.9 slow); Daniels range 59–74% Ch.4] */
  E: { fast: 0.7, slow: 0.62 },
} as const;

/** R pace = I pace − 15 s/km (6 s per 400 m). [CHOSEN, vdoto2.com shows this exact I − R gap in all 13 results 2026-12-11; to check in the book] */
export const R_FASTER_THAN_I_S_PER_KM = 15;

/** Result age: up to 6 weeks normal, 6–12 weeks warn, older = stale. [CHOSEN] spec 7.2 */
export const RESULT_AGE = {
  warnAfterDays: 42,
  staleAfterDays: 84,
} as const;
