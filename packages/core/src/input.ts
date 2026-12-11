import { RESULT_AGE, RESULT_LIMITS, VDOT_LIMITS } from './rules';
import { vdotFromResult } from './vdot';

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

const DAY_MS = 86_400_000;
/**
 * "YYYY-MM-DD" → whole days since epoch, in UTC so time zones and DST never shift the count.
 * Throws on a malformed or impossible date (2026-02-30): dates come from a picker, so this is a bug, not user input.
 */
const dayNumber = (date: string): number => {
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) : Number.NaN;
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== date) throw new RangeError(`Bad date: ${date}`);
  return ms / DAY_MS;
};

/** Checks a race result against spec 7.2. Dates are "YYYY-MM-DD"; today comes from the caller. */
export const validateResult = (
  input: { distanceM: number; durationS: number; date: string },
  today: string,
): ResultCheck => {
  const { distanceM, durationS, date } = input;
  if (distanceM < RESULT_LIMITS.minDistanceM || distanceM > RESULT_LIMITS.maxDistanceM) {
    return { ok: false, error: 'distanceOutOfRange' };
  }
  if (durationS < RESULT_LIMITS.minDurationS || durationS > RESULT_LIMITS.maxDurationS) {
    return { ok: false, error: 'durationOutOfRange' };
  }
  const vdot = vdotFromResult(distanceM, durationS);
  if (!(vdot >= VDOT_LIMITS.min && vdot <= VDOT_LIMITS.max)) return { ok: false, error: 'vdotOutOfRange' };

  const ageDays = dayNumber(today) - dayNumber(date);
  if (ageDays < 0) return { ok: false, error: 'dateInFuture' };
  if (ageDays > RESULT_AGE.staleAfterDays) return { ok: true, warnings: ['resultStale'] };
  if (ageDays > RESULT_AGE.warnAfterDays) return { ok: true, warnings: ['resultAging'] };
  return { ok: true, warnings: [] };
};
