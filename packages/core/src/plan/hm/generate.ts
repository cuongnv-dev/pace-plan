import { RACE_DISTANCE_M } from '../../distances';
import { pacesForVdot } from '../../paces';
import { DAY_PATTERN, HM_RUNS, HM_SESSIONS, HM_WEEKS, SESSION_TEMPLATES as TPL, type HmDayCode, type HmWeekSpec } from '../../rules';
import { addDays, daysBetween, HARD_KINDS, sessionKm, weekday } from '../dates';
import { buildWeek0, easyCapKm, easyFill } from '../fill';
import { floorTo, kmForMinutes, longestRecentKm, longRunKm, minEasyRunKm } from '../limits';
import { easyRun } from '../templates';
import type { IsoDate, Plan, PlanInput, Session, Week } from '../types';
import { hmLevelAt } from '../volume';
import { raceCalendar } from './calendar';
import { hmNativeWeek, hmPhaseLengths } from './pattern';
import { hmSession, type HmCode } from './sessions';

type Placed = { date: IsoDate; code: HmDayCode };

const isTType = (c: HmDayCode) => (HM_RUNS.tTypeCodes as readonly HmDayCode[]).includes(c);
const isAnchor = (c: HmDayCode) => (HM_RUNS.raceAnchorCodes as readonly HmDayCode[]).includes(c);

/**
 * Codes of one native week placed on dates, kept by runs/week (spec 7.3, HM_RUNS): weeks 1–21 from the long-run
 * day, wrapping inside the 7 days ending on `end`; weeks 22–24 by days before the race.
 */
const placeCodes = (spec: HmWeekSpec, native: number, end: IsoDate, input: PlanInput): Placed[] => {
  const runs = input.runsPerWeek;
  if (spec.fromRace) {
    const all = spec.fromRace.map(([d, code]): Placed => ({ date: addDays(input.raceDate, -d), code }));
    if (native === 24) {
      // Race week: T and the race, then E days in the book order until the runs are used.
      const keepE = HM_RUNS.raceWeekEasyOrder.slice(0, runs - 1).map((d) => addDays(input.raceDate, -d));
      return all.filter((p) => typeof p.code !== 'number' || keepE.includes(p.date));
    }
    return runs === 3 ? all.filter((p) => isAnchor(p.code) || isTType(p.code)) : all;
  }
  const winStart = addDays(end, -6);
  let longDate = addDays(winStart, (input.longRunDay - weekday(winStart) + 7) % 7);
  // Week 21's EMT sits ≥ 3 days before week 22's long run, the day after `end` (owner 2026-12-14).
  const lastEmt = addDays(end, 1 - HM_RUNS.week21.emtDaysBeforeL22);
  if (native === 21 && longDate > lastEmt) longDate = lastEmt;
  const longOffset = daysBetween(winStart, longDate);
  const { from, to } = HM_RUNS.phaseIIIFourRunsShift;
  const placed = spec.fromLong.map(([offset, code]): Placed => {
    const o = runs === 4 && spec.phase === 'III' && offset === from ? to : offset;
    const date = addDays(winStart, (longOffset + o) % 7);
    // Week 21's other Q never sits the day before L22: one day earlier, still 3 days after the EMT.
    return { date: native === 21 && o > 0 && date === end ? addDays(date, -1) : date, code };
  });
  return runs === 3 ? placed.filter((p, i) => i === 0 || isTType(p.code)) : placed;
};

/** E days of a week: the days most often run in DAY_PATTERN (the reverse of its rest order), from the anchor. */
const easyDays = (free: IsoDate[], anchor: IsoDate, count: number): IsoDate[] => {
  const prefer = [...DAY_PATTERN.restOrder].reverse();
  const rank = (d: IsoDate) => prefer.indexOf((((daysBetween(anchor, d) % 7) + 7) % 7) as (typeof prefer)[number]);
  return [...free].sort((a, b) => rank(a) - rank(b)).slice(0, Math.max(0, count));
};

/**
 * HM plan from the book's chapter 13 (spec 7.3, Plan 2d): race-anchored weeks, the native week table fitted to
 * the plan length, sessions sized by the book's limits, E runs filling the week.
 */
export const generateHmPlan = (input: PlanInput): Plan => {
  const paces = pacesForVdot(input.vdot);
  const eSlow = paces.E.slow;
  const minE = minEasyRunKm(eSlow);
  const calendar = raceCalendar(input.today, input.raceDate);
  const n = calendar.weeks.length;
  const lengths = hmPhaseLengths(n);
  const lastII = lengths.I + lengths.II;
  const peak = hmLevelAt(input.currentKmPerWeek, input.runsPerWeek, lastII);
  const longs: Session[] = [];
  const weeks: Week[] = calendar.week0 ? [buildWeek0(calendar.week0, input, minE)] : [];

  for (const cw of calendar.weeks) {
    const native = hmNativeWeek(n, cw.index);
    const spec = HM_WEEKS[native];
    if (!spec) throw new RangeError(`No HM week ${native}`);
    const end = addDays(cw.start, cw.days - 1);
    const placed = placeCodes(spec, native, end, input).filter((p) => p.date >= cw.start && p.date <= end);

    let km = cw.index <= lastII ? hmLevelAt(input.currentKmPerWeek, input.runsPerWeek, cw.index) : peak;
    if (native === 23) km = Math.floor(HM_RUNS.week23Share * peak);
    if (cw.days < 7) km = Math.floor((km * cw.days) / 7);

    const sessions: Session[] = [];
    const sd = HM_SESSIONS.stridesS;
    const eRuns: { date: IsoDate; strides: boolean; count?: number; durationS: number }[] = [];
    // Race week: E runs by the book's minutes, T sized against the E km plus its 3 × 1600 m.
    const raceE = placed.filter((p) => typeof p.code === 'number').map((p) => kmForMinutes(p.code as number, eSlow));
    if (native === 24) km = Math.floor(raceE.reduce((a, b) => a + b, 0) + (HM_SESSIONS.raceT.reps * HM_SESSIONS.raceT.repM) / 1000);

    const anchor = placed.find((p) => p.code === spec.fromLong[0]?.[1] || isAnchor(p.code))?.date ?? end;
    let longCapKm = longRunKm({ goal: 'HM', weekKm: km, eSlowSecPerKm: eSlow, longestRecentKm: longestRecentKm(longs, anchor, input) });
    if (cw.days < 7) longCapKm = Math.min(longCapKm, input.longestRunKm);

    for (const { date, code } of placed) {
      if (code === 'race') sessions.push({ date, kind: 'race', steps: [{ zone: 'race', distanceM: RACE_DISTANCE_M.HM }] });
      else if (typeof code === 'number') sessions.push({ date, kind: 'easy', steps: easyRun(kmForMinutes(code, eSlow), false) });
      else {
        const s = hmSession(code as HmCode, { weekKm: km, paces, vdot: input.vdot, longCapKm });
        if (s.kind === 'easy') eRuns.push({ date, strides: true, durationS: sd });
        else {
          const session: Session = { date, kind: s.kind, steps: s.steps };
          sessions.push(session);
          if (s.kind === 'long') longs.push(session);
        }
      }
    }
    sessions.splice(0, sessions.length, ...sessions.filter((s) => !eRuns.some((r) => r.date === s.date)));
    if (native === 24) {
      // A T below its floor becomes a 30-min E run (no strides in race week).
      eRuns.forEach((r) => sessions.push({ date: r.date, kind: 'easy', steps: easyRun(minE, false) }));
      eRuns.length = 0;
    }

    // E days up to the runs/week; strides on the first `strides.days` of them (Phase I) or on the days the book marks.
    if (native !== 24) {
      const taken = new Set(placed.map((p) => p.date));
      const free = Array.from({ length: cw.days }, (_, i) => addDays(cw.start, i)).filter((d) => !taken.has(d));
      const days = easyDays(free, anchor, input.runsPerWeek - placed.length).sort();
      days.forEach((date, i) => eRuns.push({ date, strides: i < (spec.strides?.days ?? 0), count: spec.strides?.count, durationS: sd }));
      const winStart = addDays(end, -6);
      for (const [o, count] of spec.stridesOn ?? []) {
        const target = addDays(winStart, (daysBetween(winStart, anchor) + o) % 7);
        const dist = (d: IsoDate) => Math.abs(daysBetween(target, d));
        const pick = eRuns.filter((r) => !r.strides).sort((a, b) => dist(a.date) - dist(b.date) || a.date.localeCompare(b.date))[0];
        if (pick) Object.assign(pick, { strides: true, count });
      }
      const used = sessions.reduce((sum, s) => sum + sessionKm(s), 0);
      const longRef = sessions.find((s) => s.kind === 'long') ?? longs.at(-1);
      sessions.push(...easyFill(km - used, eRuns, minE, easyCapKm(longRef, input)));
    }
    sessions.sort((a, b) => a.date.localeCompare(b.date));
    weeks.push({ index: cw.index, phase: spec.phase, start: cw.start, days: cw.days, km, recovery: false, taper: native >= 23, sessions });
  }

  const natives = new Map(calendar.weeks.map((cw) => [cw.index, hmNativeWeek(n, cw.index)]));
  const final = breakQAcrossWeeks(weeks, input, minE, natives);
  const longKms = final.flatMap((w) => w.sessions.filter((s) => s.kind === 'long').map(sessionKm));
  return { goal: 'HM', raceDate: input.raceDate, weeks: final, peakKm: peak, maxLongRunKm: longKms.length ? Math.max(...longKms) : 0 };
};

/**
 * A Q next to a hard day of another week becomes an E run of the same km, at least 30 min (capped by the long run,
 * dropped under 30 min). Inside a week, and between weeks that follow each other in the book (week 9's Saturday Q
 * before week 10's long run), the book's pairs stay (spec 7.3; owner 2026-12-14).
 */
const breakQAcrossWeeks = (weeks: Week[], input: PlanInput, minE: number, natives: Map<number, number>): Week[] => {
  const hardWeek = new Map<IsoDate, number>();
  weeks.forEach((w) => w.sessions.filter((s) => HARD_KINDS.includes(s.kind)).forEach((s) => hardWeek.set(s.date, w.index)));
  let lastLong: Session | undefined;
  return weeks.map((w) => {
    const longRef = w.sessions.find((s) => s.kind === 'long') ?? lastLong;
    lastLong = longRef;
    const sessions = w.sessions
      .map((s): Session | null => {
        const clash = [-1, 1].some((d) => {
          const other = hardWeek.get(addDays(s.date, d));
          const book = Math.abs((natives.get(other ?? -1) ?? NaN) - (natives.get(w.index) ?? NaN)) === 1;
          return other !== undefined && other !== w.index && !book;
        });
        if (s.kind !== 'quality' || !clash) return s;
        hardWeek.delete(s.date);
        // At least the 30-min E minimum, so a short Q keeps its run day.
        const km = floorTo(Math.min(Math.max(sessionKm(s), minE), easyCapKm(longRef, input)), TPL.easyRoundKm);
        return km < minE ? null : { date: s.date, kind: 'easy', steps: easyRun(km, false) };
      })
      .filter((s): s is Session => s !== null);
    return { ...w, sessions };
  });
};
