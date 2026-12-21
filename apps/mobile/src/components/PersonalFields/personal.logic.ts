import { parseKm, type IsoDate } from '@paceplan/core';

import type { Profile } from '@/data/planApi';
import type { ProfileValues } from '@/data/planDraft';

/** Bounds of the optional personal fields. Weight and height follow the profiles table (numeric(4,1), integer). */
export const PERSONAL_LIMITS = {
  birthYearMin: 1920,
  /** The runner is at least this old: the latest birth year is this year minus it. */
  birthYearMinAge: 10,
  weightKg: { min: 30, max: 200 },
  heightCm: { min: 120, max: 220 },
  nameMaxLength: 100, // profiles.display_name
} as const;

export const birthYearRange = (today: IsoDate) => ({ min: PERSONAL_LIMITS.birthYearMin, max: Number(today.slice(0, 4)) - PERSONAL_LIMITS.birthYearMinAge });

export type PersonalValues = Pick<ProfileValues, 'name' | 'birthYear' | 'sex' | 'weightKg' | 'heightCm'>;
export type PersonalErrors = { birthYear?: 'birthYear'; weightKg?: 'weight'; heightCm?: 'height' };

/** Plain number typed with "." or ","; null on bad syntax. */
export const parseNumber = (text: string): number | null => {
  const m = parseKm(text);
  return m === null ? null : m / 1000;
};
const inRange = (n: number, { min, max }: { min: number; max: number }) => n >= min && n <= max;
const toDigits = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','));

/** Saved data as typed text. */
export const personalValues = (p: Profile | null): PersonalValues => ({
  name: p?.displayName ?? '',
  birthYear: toDigits(p?.birthYear),
  sex: p?.sex ?? null,
  weightKg: toDigits(p?.weightKg),
  heightCm: toDigits(p?.heightCm),
});

/** Optional fields: empty is fine (null); a typed value must be valid. */
export function readPersonal(v: PersonalValues, today: IsoDate): { personal: Profile; errors: PersonalErrors } {
  const errors: PersonalErrors = {};
  const optional = <K extends keyof PersonalErrors>(key: K, code: PersonalErrors[K], read: (t: string) => number | null): number | null => {
    const text = v[key].trim();
    if (!text) return null;
    const n = read(text);
    if (n === null) errors[key] = code;
    return n;
  };
  const year = birthYearRange(today);
  const birthYear = optional('birthYear', 'birthYear', (t) => (/^\d{4}$/.test(t) && inRange(Number(t), year) ? Number(t) : null));
  const weightKg = optional('weightKg', 'weight', (t) => {
    const n = parseNumber(t);
    return n !== null && inRange(n, PERSONAL_LIMITS.weightKg) ? Math.round(n * 10) / 10 : null;
  });
  const heightCm = optional('heightCm', 'height', (t) => (/^\d+$/.test(t) && inRange(Number(t), PERSONAL_LIMITS.heightCm) ? Number(t) : null));
  // By code points, as the database counts them: a cut by `slice` can leave half an emoji, which it refuses.
  const displayName = Array.from(v.name.trim()).slice(0, PERSONAL_LIMITS.nameMaxLength).join('') || null;
  return { personal: { displayName, birthYear, sex: v.sex, weightKg, heightCm }, errors };
}
