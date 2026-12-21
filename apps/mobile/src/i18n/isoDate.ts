import type { IsoDate } from '@paceplan/core';

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD (the runner's day, not UTC). */
export const toIsoDate = (d: Date): IsoDate => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** Local time as HH:MM. */
export const toTime = (d: Date): string => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

/** Local midnight of an ISO day: the inverse of `toIsoDate`. */
export const fromIsoDate = (d: IsoDate): Date => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day);
};

/** The local day of a value from outside (a link, the storage); null when it is not one real ISO day. */
export const readIsoDate = (value: unknown): Date | null => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = fromIsoDate(value);
  return toIsoDate(day) === value ? day : null; // "2026-02-30" reads as another day
};
