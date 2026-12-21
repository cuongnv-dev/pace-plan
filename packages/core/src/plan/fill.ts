import { DAY_PATTERN, SESSION_TEMPLATES as TPL } from '../rules';
import { addDays, daysBetween, sessionKm } from './dates';
import { floorTo } from './limits';
import { easyRun } from './templates';
import type { IsoDate, PlanInput, Session, Week } from './types';

/** A day that gets an E run, with its strides. */
export type EDay = { date: IsoDate; strides: boolean; count?: number; durationS?: number; restS?: number };

/** Marks strides on the E day without them nearest `target` (the earlier one on a tie); none left → no change. */
export const addStridesNear = (days: EDay[], target: IsoDate, count: number): void => {
  const dist = (d: EDay) => Math.abs(daysBetween(target, d.date));
  const pick = days.filter((d) => !d.strides).sort((a, b) => dist(a) - dist(b) || a.date.localeCompare(b.date))[0];
  if (pick) Object.assign(pick, { strides: true, count });
};

/** Longest E run allowed: the long run (this week's, else the last one), else the input's longest run. */
export const easyCapKm = (longRef: Session | undefined, input: PlanInput): number =>
  TPL.easyMaxOfLongRun * (longRef ? sessionKm(longRef) : input.longestRunKm);

/**
 * A race-week E run at the book's minutes (`km` its estimate), not capped by the last long run (owner 2026-12-14);
 * under `minKm` (30 min) it is dropped.
 */
export const bookEasyRun = (date: IsoDate, km: number, minKm: number, durationS: number): Session[] =>
  km < minKm ? [] : [{ date, kind: 'easy', steps: [{ zone: 'E', durationS, distanceM: km * 1000 }] }];

/**
 * E runs on `days` sharing what is left of `km` (D2t): even split rounded down to 0.5 km, at most `maxKm` each
 * (the long run); while a run would be under `minKm` (30 min, spec 7.3), drop the last one (it becomes a rest day).
 */
export const easyFill = (
  remaining: number,
  days: EDay[],
  minKm: number,
  maxKm = Infinity,
): Session[] => {
  const runs = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let per = 0;
  while (runs.length) {
    per = floorTo(Math.min(remaining / runs.length, maxKm), TPL.easyRoundKm);
    if (per >= minKm) break;
    runs.pop();
  }
  return runs.map((r) => ({ date: r.date, kind: 'easy', steps: easyRun(per, r.strides, r.count, r.durationS, r.restS) }));
};

/** Week 0 (D2d): E only, on its last days, strides from the 3rd run. */
export const buildWeek0 = ({ start, days }: { start: IsoDate; days: number }, input: PlanInput, minKm: number): Week => {
  const count = Math.min(days, Math.max(1, Math.round((input.runsPerWeek * days) / 7)));
  const km = Math.floor((input.currentKmPerWeek * days) / 7);
  const runDays = Array.from({ length: count }, (_, i) => ({
    date: addDays(start, days - count + i),
    strides: i + 1 >= TPL.week0StridesFromRun,
  }));
  const sessions = easyFill(km, runDays, minKm, easyCapKm(undefined, input));
  // Week km = its runs (a run under 30 min is dropped, leaving fewer km than the budget).
  return { index: 0, phase: 'pre', start, days, km: Math.floor(sessions.reduce((a, s) => a + sessionKm(s), 0)), recovery: false, taper: false, sessions };
};

/** E days of a week: the days most often run in DAY_PATTERN (the reverse of its rest order), from the anchor. */
export const easyDays = (free: IsoDate[], anchor: IsoDate, count: number): IsoDate[] => {
  const prefer = [...DAY_PATTERN.restOrder].reverse();
  const rank = (d: IsoDate) => prefer.indexOf((((daysBetween(anchor, d) % 7) + 7) % 7) as (typeof prefer)[number]);
  return [...free].sort((a, b) => rank(a) - rank(b)).slice(0, Math.max(0, count));
};

/**
 * E days of a training week, besides its book sessions on `sessionDays`: up to the runs/week; in a first week of 4–6 days their
 * share of them, never below its sessions. The day the plan is made is never hard: its session leaves an E run, or a rest day
 * when the runs are used (spec 7.3, owner 2026-12-21).
 */
export const weekEasyDays = (cw: { start: IsoDate; days: number }, sessionDays: IsoDate[], anchor: IsoDate, { runsPerWeek, today }: PlanInput): IsoDate[] => {
  const kept = sessionDays.filter((d) => d !== today).length;
  const runs = cw.days < 7 ? Math.max(Math.round((runsPerWeek * cw.days) / 7), kept) : runsPerWeek;
  const count = Math.max(0, runs - kept);
  const first = kept < sessionDays.length ? [today] : [];
  const free = Array.from({ length: cw.days }, (_, i) => addDays(cw.start, i)).filter((d) => !sessionDays.includes(d));
  return [...first, ...easyDays(free, anchor, count - first.length)].slice(0, count);
};
