import { formatKm, parseDuration, parseKm, RACE_DISTANCE_M, RESULT_LIMITS, shownVdot, validateResult, VDOT_LIMITS, type RaceResult, type ResultWarning } from '@paceplan/core';

import { fromIsoDate, toIsoDate } from '@/i18n/isoDate';

export const RACES = ['5K', '10K', 'HM', 'FM'] as const;
export type DistanceChoice = (typeof RACES)[number] | 'custom';

export type FormValues = { distance: DistanceChoice; customKm: string; duration: string; date: Date };

export type FormErrors = {
  distance?: 'distanceInvalid' | 'distanceOutOfRange';
  duration?: 'durationInvalid' | 'durationInvalidHours' | 'durationOutOfRange';
  result?: 'vdotOutOfRange' | 'vdotTooHigh' | 'dateInFuture';
};

export type FormRead = { ok: true; result: RaceResult; warnings: ResultWarning[] } | { ok: false; errors: FormErrors };

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Accepted result distances, formatted for the i18n {{minKm}}–{{maxKm}} strings. */
export const resultKmRange = () => ({ minKm: formatKm(RESULT_LIMITS.minDistanceM), maxKm: formatKm(RESULT_LIMITS.maxDistanceM) });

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
    if (durationS === null) errors.duration = /:.*:/.test(values.duration) ? 'durationInvalidHours' : 'durationInvalid';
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
    case 'vdotOutOfRange':
      return { ok: false, errors: { result: shownVdot(distanceM, durationS) > VDOT_LIMITS.max ? 'vdotTooHigh' : check.error } };
    default:
      return { ok: false, errors: { result: check.error } };
  }
}

/** The form values that read back as exactly this saved result. */
export function resultValues({ distanceM, durationS, date }: RaceResult): FormValues {
  const distance = RACES.find((d) => RACE_DISTANCE_M[d] === distanceM) ?? 'custom';
  return {
    distance,
    // Not formatKm: it rounds to whole metres, and the form takes millimetres.
    customKm: distance === 'custom' ? String(Number((distanceM / 1000).toFixed(6))).replace('.', ',') : '',
    duration: formatDuration(durationS),
    date: fromIsoDate(date),
  };
}

/**
 * Time field while typing: keeps digits only (at most 6) and puts the colons in from the right,
 * so "14500" shows "1:45:00". When backspace removes a colon, the digit before it goes too.
 */
export function formatDurationInput(next: string, prev: string): string {
  const onlyDigits = (text: string) => text.replace(/\D/g, '');
  let digits = onlyDigits(next);
  if (next.length === prev.length - 1 && digits === onlyDigits(prev)) {
    const colon = [...prev].findIndex((char, i) => char !== next[i]);
    digits = onlyDigits(prev.slice(0, colon)).slice(0, -1) + onlyDigits(prev.slice(colon));
  }
  digits = digits.slice(0, 6);
  if (digits.length <= 2) return digits;
  const ss = digits.slice(-2);
  const rest = digits.slice(0, -2);
  return rest.length <= 2 ? `${rest}:${ss}` : `${rest.slice(0, -2)}:${rest.slice(-2)}:${ss}`;
}
