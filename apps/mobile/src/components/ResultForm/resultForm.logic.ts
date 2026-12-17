import { formatKm, parseDuration, parseKm, RACE_DISTANCE_M, RESULT_LIMITS, validateResult, type RaceResult, type ResultWarning } from '@paceplan/core';

export type DistanceChoice = '5K' | '10K' | 'HM' | 'FM' | 'custom';

export type FormValues = { distance: DistanceChoice; customKm: string; duration: string; date: Date };

export type FormErrors = {
  distance?: 'distanceInvalid' | 'distanceOutOfRange';
  duration?: 'durationInvalid' | 'durationOutOfRange';
  result?: 'vdotOutOfRange' | 'dateInFuture';
};

export type FormRead = { ok: true; result: RaceResult; warnings: ResultWarning[] } | { ok: false; errors: FormErrors };

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Accepted result distances, formatted for the i18n {{minKm}}–{{maxKm}} strings. */
export const resultKmRange = () => ({ minKm: formatKm(RESULT_LIMITS.minDistanceM), maxKm: formatKm(RESULT_LIMITS.maxDistanceM) });

/** Local calendar date as YYYY-MM-DD (the runner's day, not UTC). */
export const toIsoDate = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** Local midnight of an ISO day: the inverse of `toIsoDate`. */
export const fromIsoDate = (d: string): Date => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day);
};

/** Seconds → "m:ss" under an hour, "h:mm:ss" from an hour (the way the field is typed). */
export const formatDuration = (seconds: number): string => {
  const s = Math.round(seconds); // before the split, so 59.6 s carries into the minutes
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = pad2(s % 60);
  return h > 0 ? `${h}:${pad2(m)}:${sec}` : `${m}:${sec}`;
};

/** Reads the form: syntax errors per field first, then core validation, each error on the field it belongs to. */
export function readForm(values: FormValues, today: Date): FormRead {
  const distanceM = values.distance === 'custom' ? parseKm(values.customKm) : RACE_DISTANCE_M[values.distance];
  const durationS = parseDuration(values.duration);
  if (distanceM === null || durationS === null) {
    const errors: FormErrors = {};
    if (distanceM === null) errors.distance = 'distanceInvalid';
    if (durationS === null) errors.duration = 'durationInvalid';
    return { ok: false, errors };
  }
  const result = { distanceM, durationS, date: toIsoDate(values.date) };
  const check = validateResult(result, toIsoDate(today));
  if (check.ok) return { ok: true, result, warnings: check.warnings };
  switch (check.error) {
    case 'distanceOutOfRange':
      return { ok: false, errors: { distance: check.error } };
    case 'durationOutOfRange':
      return { ok: false, errors: { duration: check.error } };
    default:
      return { ok: false, errors: { result: check.error } };
  }
}

/**
 * Time field while typing: keeps digits only (at most 6) and puts the colons in from the right,
 * so "14500" shows "1:45:00". When backspace removes a colon, the digit before it goes too.
 */
export function formatDurationInput(next: string, prev: string): string {
  let digits = next.replace(/\D/g, '');
  if (next.length < prev.length && digits === prev.replace(/\D/g, '')) digits = digits.slice(0, -1);
  digits = digits.slice(0, 6);
  if (digits.length <= 2) return digits;
  const ss = digits.slice(-2);
  const rest = digits.slice(0, -2);
  return rest.length <= 2 ? `${rest}:${ss}` : `${rest.slice(0, -2)}:${rest.slice(-2)}:${ss}`;
}
