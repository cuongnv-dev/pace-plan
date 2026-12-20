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
