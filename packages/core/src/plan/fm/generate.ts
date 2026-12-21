import { pacesForVdot } from '../../paces';
import { FM_2Q, FM_CYCLE4, FM_CYCLE5, FM_FINAL12 } from '../../rules';
import { addDays, daysBetween, sessionKm } from '../dates';
import { addStridesNear, bookEasyRun, buildWeek0, easyCapKm, easyFill, weekEasyDays, type EDay } from '../fill';
import { kmForMinutes, longestRecentKm, longRunKm, minEasyRunKm } from '../limits';
import type { FmPlanId, IsoDate, Phase, Plan, PlanInput, Session, Week } from '../types';
import { levelAt } from '../volume';
import { fmCalendar, q1DateOf, weeksToRace } from './calendar';
import { fmPlanOf, fmRaceSession } from './plan';
import { fmSession, type FmCtx, type FmSession } from './sessions';
import { TABLE_2Q, TABLE_4W, TABLE_F12, type Band2Q, type Cell, type RaceWeek2Q } from './tables';

/** A 2Q-shaped FM program as data (Plan 2e-a; 2e-b adds the 4-week cycle and Final 12 this way). */
export type TwoQProgram = {
  id: FmPlanId;
  nativeWeeks: number;
  bands: readonly Band2Q[];
  /** [from weeks to race, VDOT offset], highest first. */
  vdotOffset: readonly (readonly [number, number])[];
};

export const TWO_Q: TwoQProgram = { id: '2Q', nativeWeeks: FM_2Q.nativeWeeks, bands: TABLE_2Q, vdotOffset: FM_2Q.vdotOffset };

export const CYCLE4: TwoQProgram = { id: 'cycle4', nativeWeeks: FM_CYCLE4.nativeWeeks, bands: TABLE_4W, vdotOffset: FM_CYCLE4.vdotOffset };

export const FINAL12: TwoQProgram = { id: 'final12', nativeWeeks: FM_FINAL12.nativeWeeks, bands: TABLE_F12, vdotOffset: FM_FINAL12.vdotOffset };

/**
 * One book session: `long` on the long-run day (2Q's Q1), `day4` three days later (Q2), `day5` four days later (5-week
 * R/I). `cell` is a book cell, or a builder sized from this week's limits (5-week cycle).
 */
export type FmSlotCell = { cell: Cell | ((ctx: FmCtx) => FmSession); slot: 'long' | 'day4' | 'day5'; raceSlot?: true };
/** A book week as the week builder reads it; `noQ` = E only (recovery); `noStrides` = none that week; `strides`: its printed counts on Q1 + 1 and Q1 + 6. */
export type FmBookWeek = { p: number; sessions: readonly FmSlotCell[]; noQ?: true; noStrides?: true; strides?: readonly [number, number] };
/** An FM program for `generateFm`: its book weeks by weeks to race and its race week, both for peak P. */
export type FmSource = {
  id: FmPlanId;
  nativeWeeks: number;
  vdotOffset: TwoQProgram['vdotOffset'];
  /** Cells in minutes: the week's km is what its sessions hold (D19). */
  byTime?: boolean;
  week: (w: number, peak: number) => FmBookWeek | undefined;
  race: (peak: number) => RaceWeek2Q;
};

/** Days after Q1 of each slot. */
const SLOT_DAY: Record<FmSlotCell['slot'], number> = { long: 0, day4: FM_2Q.q2AfterQ1Days, day5: FM_CYCLE5.fastOffset };
/** Phase field by VDOT block (label only, CHOSEN). */
const BLOCK_PHASE: readonly Phase[] = ['II', 'III', 'IV'];
type RaceDay = keyof RaceWeek2Q['minutes'];
const isEDay = (d: number): d is RaceDay => d !== FM_2Q.raceWeekQ2Day;

/**
 * FM plan from a 2Q program (spec 7.3, Plan 2e-a): calendar weeks counted back from race day, the band chosen by the
 * longest week P, week km min(p × staircase peak, staircase, P), the book's Q cells as printed, E runs fill the week.
 */
export const generateTwoQ = (input: PlanInput, program: TwoQProgram): Plan => {
  const bandOf = (peak: number) => program.bands.find((b) => peak <= b.maxKm) ?? (program.bands.at(-1) as Band2Q);
  return generateFm(input, {
    ...program,
    week: (w, peak) => {
      const cells = bandOf(peak).weeks[w];
      if (!cells) return undefined;
      if ('noQ' in cells) return { p: cells.p, sessions: [], noQ: true };
      return { p: cells.p, sessions: [{ cell: cells.q1, slot: 'long' }, { cell: cells.q2, slot: 'day4' }] };
    },
    race: (peak) => bandOf(peak).race,
  });
};

/**
 * P, the longest week the runner runs in the plan (book p320; spec 7.3): the staircase level of the last week that has the table's largest
 * fraction. P chooses the table's band, so it must give itself back (owner 2026-12-21); near a band's edge it can be that no band holds
 * its own P (the lower band's lies in the next one, the next one's in the lower): then the lower P holds (chosen).
 */
const longestWeekKm = (program: FmSource, n: number, level: (i: number) => number): number => {
  const reached = (peak: number): number => {
    let last = { w: 1, p: 0 };
    for (let w = Math.min(n, program.nativeWeeks); w > 1; w--) {
      const p = program.week(w, peak)?.p ?? 0;
      if (p >= last.p) last = { w, p };
    }
    return level(n - last.w + 1);
  };
  const levels = Array.from({ length: n }, (_, i) => level(i + 1));
  return levels.find((km) => reached(km) === km) ?? Math.min(...levels.map(reached));
};

/**
 * FM plan from book weeks (Plans 2e-a…2e-c): their sessions lie on one line of dates (`q1DateOf`), cut into calendar weeks that
 * count back from the race and hold the week km min(p × staircase peak, staircase, P); the race week by minutes, E runs fill the week.
 */
export const generateFm = (input: PlanInput, program: FmSource): Plan => {
  const runs = input.runsPerWeek;
  const calendar = fmCalendar(input.today, input.raceDate);
  const n = calendar.weeks.length;
  const level = (i: number) => levelAt(input.currentKmPerWeek, runs, i);
  const staircasePeak = level(n - 1);
  const peak = longestWeekKm(program, n, level);
  const race = program.race(peak);
  const longs: Session[] = [];
  const weeks: Week[] = calendar.week0 ? [buildWeek0(calendar.week0, input, minEasyRunKm(pacesForVdot(input.vdot).E.slow))] : [];

  for (const cw of calendar.weeks) {
    const w = weeksToRace(n, cw.index);
    const block = Math.max(0, program.vdotOffset.findIndex(([from]) => w >= from));
    const vdot = input.vdot + (program.vdotOffset[block]?.[1] ?? 0);
    const paces = pacesForVdot(vdot);
    const minE = minEasyRunKm(paces.E.slow);
    const isBase = w > program.nativeWeeks;
    const end = addDays(cw.start, cw.days - 1);
    const winStart = addDays(input.raceDate, -7 * w);
    const q1Date = q1DateOf(w, input);
    const longCap = (date: IsoDate, weekKm: number) =>
      longRunKm({ goal: 'FM', fmPlan: program.id, weekKm, eSlowSecPerKm: paces.E.slow, longestRecentKm: longestRecentKm(longs, date, input) });
    const sessions: Session[] = [];
    let km: number;
    let noQ = false;
    let hasBook = false;

    if (w === 1) {
      // Race week: E runs by the book's minutes on the days kept by runs/week, day 5 the band's Q2 cell.
      const keep = FM_2Q.raceWeekKeep.filter((d) => !isEDay(d) || race.minutes[d] !== undefined).slice(0, runs);
      for (const d of keep.filter(isEDay)) {
        const min = race.minutes[d];
        if (min === undefined) continue;
        sessions.push(...bookEasyRun(addDays(input.raceDate, -d), kmForMinutes(min, paces.E.slow), minE, min * 60));
      }
      const qDate = addDays(input.raceDate, -FM_2Q.raceWeekQ2Day);
      const q2 = fmSession(race.q2, { paces, longCapKm: 0 });
      if (q2.kind !== 'easy') sessions.push({ date: qDate, kind: q2.kind, steps: q2.steps });
      km = Math.floor(sessions.reduce((a, s) => a + sessionKm(s), 0));
      sessions.push(fmRaceSession(input.raceDate));
    } else {
      // The days of this calendar week belong to book week `w` and, from its next long-run day on, to `w` − 1.
      const books = [w, w - 1].filter((b) => b > 1).map((b) => ({ b, q1: q1DateOf(b, input), cells: b > program.nativeWeeks ? undefined : program.week(b, peak) }));
      const cells = books[0]?.cells;
      // The E-only book week is this calendar week when most of its days are here.
      noQ = books.some(({ q1, cells: c }) => !!c?.noQ && Math.abs(daysBetween(winStart, q1)) <= 3);
      km = cells ? Math.floor(Math.min(cells.p * staircasePeak, level(cw.index), peak)) : level(cw.index);
      if (cw.days < 7) km = Math.floor((km * cw.days) / 7);
      const strides = w > FM_2Q.strides.noneFromWeek && !cells?.noStrides;
      const eDay = (date: IsoDate, withStrides: boolean): EDay => ({ date, strides: withStrides, count: FM_2Q.strides.count, durationS: FM_2Q.strides.durationS });
      const qs = books.flatMap(({ q1, cells: c }) => (c?.sessions ?? []).map((s) => [addDays(q1, SLOT_DAY[s.slot]), s] as const)).filter(([d]) => d >= cw.start && d <= end);
      hasBook = qs.length > 0;

      // The week's sessions: the book cells, then E runs filling what is left of `km`.
      const out: Session[] = [];
      const eRuns: EDay[] = [];
      for (const [date, { cell, raceSlot }] of qs) {
        if (date === input.today) continue; // `weekEasyDays`
        const ctx: FmCtx = { weekKm: km, paces, longCapKm: longCap(date, km) };
        const s = typeof cell === 'function' ? cell(ctx) : fmSession(cell, ctx);
        if (s.kind === 'easy') eRuns.push(eDay(date, strides));
        else out.push({ date, kind: s.kind, steps: s.steps, ...(s.optional ? { optional: true as const } : {}), ...(raceSlot ? { raceSlot } : {}) });
      }
      weekEasyDays(cw, qs.map(([d]) => d), q1Date, input).forEach((d) => eRuns.push(eDay(d, false)));
      // Strides on the E days nearest Q1 + 1 and Q1 + 6 of each book week [DANIELS p320, p355].
      for (const { b, q1, cells: c } of books) {
        if (b <= FM_2Q.strides.noneFromWeek || c?.noStrides) continue;
        FM_2Q.strides.q1Offsets.map((o) => addDays(q1, o)).forEach((d, i) => {
          if (d >= winStart && d <= end) addStridesNear(eRuns, d, c?.strides?.[i] ?? FM_2Q.strides.count);
        });
      }
      const used = out.reduce((a, s) => a + sessionKm(s), 0);
      const long = out.find((s) => s.kind === 'long');
      // Without a long run: the one this week would allow, at least the 30-min minimum, as HM (owner 2026-12-21).
      const maxE = long ? easyCapKm(long, input) : Math.max(minE, longCap(cw.start, km));
      const built = [...out, ...easyFill(km - used, eRuns, minE, maxE)];
      // Time plans: the staircase only budgets the E runs; the week's km is what its sessions hold (owner 2026-12-15).
      if (program.byTime) km = Math.floor(built.reduce((a, x) => a + sessionKm(x), 0));
      sessions.push(...built);
      longs.push(...built.filter((s) => s.kind === 'long'));
    }

    sessions.sort((a, b) => a.date.localeCompare(b.date));
    const phase = isBase && !hasBook ? 'I' : (BLOCK_PHASE[block] ?? 'IV');
    weeks.push({ index: cw.index, phase, start: cw.start, days: cw.days, km, recovery: noQ, taper: w <= FM_2Q.taperFromWeek, sessions, vdot });
  }

  return fmPlanOf(program.id, input.raceDate, weeks, peak);
};
