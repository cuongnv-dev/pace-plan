import { assertIsoDate, daysBetween } from './plan/dates';
import { RESULT_AGE, RESULT_LIMITS, VDOT_LIMITS } from './rules';
import { shownVdot } from './vdot';

/** "mm:ss" or "h:mm:ss" → seconds. Two parts always mean mm:ss, so "1:45" is 105 s. null on bad syntax. */
export const parseDuration = (text: string): number | null => {
  const m = /^(?:(\d+):([0-5]\d)|(\d+)):([0-5]\d)$/.exec(text.trim());
  if (!m) return null;
  const [, h, mm, mOnly, ss] = m;
  return h !== undefined ? Number(h) * 3600 + Number(mm) * 60 + Number(ss) : Number(mOnly) * 60 + Number(ss);
};

/** Km typed with "." or "," as decimal mark → meters. null on bad syntax. */
export const parseKm = (text: string): number | null => {
  const t = text.trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(t)) return null;
  return Math.round(Number(t.replace(',', '.')) * 1e6) / 1e3; // to the millimeter: 21.0975 × 1000 is not exact in floats
};

export type ResultWarning = 'resultAging' | 'resultStale';
export type ResultError = 'distanceOutOfRange' | 'durationOutOfRange' | 'vdotOutOfRange' | 'dateInFuture';
export type ResultCheck = { ok: true; warnings: ResultWarning[] } | { ok: false; error: ResultError };


/** A race result as entered: distance, finish time and race date (YYYY-MM-DD). */
export type RaceResult = { distanceM: number; durationS: number; date: string };

/** Checks a race result against spec 7.2; the VDOT is the shown one, so 30.0 on screen is accepted. Dates are "YYYY-MM-DD"; today comes from the caller. */
export const validateResult = (
  input: RaceResult,
  today: string,
): ResultCheck => {
  const { distanceM, durationS, date } = input;
  if (distanceM < RESULT_LIMITS.minDistanceM || distanceM > RESULT_LIMITS.maxDistanceM) {
    return { ok: false, error: 'distanceOutOfRange' };
  }
  if (durationS < RESULT_LIMITS.minDurationS || durationS > RESULT_LIMITS.maxDurationS) {
    return { ok: false, error: 'durationOutOfRange' };
  }
  const vdot = shownVdot(distanceM, durationS);
  if (!(vdot >= VDOT_LIMITS.min && vdot <= VDOT_LIMITS.max)) return { ok: false, error: 'vdotOutOfRange' };

  const ageDays = daysBetween(assertIsoDate(date), assertIsoDate(today));
  if (ageDays < 0) return { ok: false, error: 'dateInFuture' };
  if (ageDays > RESULT_AGE.staleAfterDays) return { ok: true, warnings: ['resultStale'] };
  if (ageDays > RESULT_AGE.warnAfterDays) return { ok: true, warnings: ['resultAging'] };
  return { ok: true, warnings: [] };
};
