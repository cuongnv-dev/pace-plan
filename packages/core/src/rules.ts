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
 */
export const VDOT_LIMITS = {
  min: 25,
  max: 85,
} as const;

/** Result age: up to 6 weeks normal, 6–12 weeks warn, older = stale. [CHOSEN] spec 7.2 */
export const RESULT_AGE = {
  warnAfterDays: 42,
  staleAfterDays: 84,
} as const;
