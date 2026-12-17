// Daniels–Gilbert VDOT (spec 7.1). v = velocity in m/min, t = time in min.

/** Oxygen cost (ml/kg/min) of running at v m/min. */
const vo2AtVelocity = (v: number): number => -4.6 + 0.182258 * v + 0.000104 * v * v;

/** Share of VO2max a runner can hold for t minutes. */
const fractionOfVo2Max = (t: number): number =>
  0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);

/** VDOT from a race result. Not rounded. */
export const vdotFromResult = (distanceM: number, durationS: number): number => {
  const t = durationS / 60;
  return vo2AtVelocity(distanceM / t) / fractionOfVo2Max(t);
};

/** The VDOT the app shows, saves and takes paces from: one decimal, so the Pace tab and a plan give the same paces (owner 2026-12-16). */
export const shownVdot = (distanceM: number, durationS: number): number => Math.round(vdotFromResult(distanceM, durationS) * 10) / 10;

/** Velocity (m/min) whose oxygen cost is vo2: positive root of the VO2 polynomial. */
export const velocityAtVo2 = (vo2: number): number => {
  const a = 0.000104;
  const b = 0.182258;
  const c = -4.6 - vo2;
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
};

// Numeric search bounds for raceTimeForVdot, not a training rule: wide enough for any real result
// (RESULT_LIMITS accepts 210 s to 6 h).
const SEARCH_MIN_S = 60;
const SEARCH_MAX_S = 24 * 3600;

/**
 * Race time (s) at which a runner of this VDOT covers distanceM. Bisection to 0.1 s; VDOT falls as time grows.
 * NaN when no time between 60 s and 24 h gives this VDOT.
 */
export const raceTimeForVdot = (distanceM: number, vdot: number): number => {
  let lo = SEARCH_MIN_S;
  let hi = SEARCH_MAX_S;
  if (!(vdotFromResult(distanceM, lo) >= vdot && vdot >= vdotFromResult(distanceM, hi))) return Number.NaN;
  while (hi - lo > 0.1) {
    const mid = (lo + hi) / 2;
    if (vdotFromResult(distanceM, mid) > vdot) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
};
