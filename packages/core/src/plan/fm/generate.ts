import { pacesForVdot } from '../../paces';
import { FM_2Q, FM_CYCLE4, FM_CYCLE5, FM_FINAL12 } from '../../rules';
import { addDays, daysBetween, sessionKm, weekday } from '../dates';
import { bookEasyRun, buildWeek0, easyCapKm, easyDays, easyFill } from '../fill';
import { kmForMinutes, longestRecentKm, longRunKm, minEasyRunKm } from '../limits';
import type { FmPlanId, IsoDate, Phase, Plan, PlanInput, Session, Week } from '../types';
import { levelAt } from '../volume';
import { fmCalendar, weeksToRace } from './calendar';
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
/** A book week as the week builder reads it; `noQ` = E only (recovery); `noStrides` = none that week. */
export type FmBookWeek = { p: number; sessions: readonly FmSlotCell[]; noQ?: true; noStrides?: true };
/** An FM program for `generateFm`: its book weeks by weeks to race and its race week, both for peak P. */
export type FmSource = {
  id: FmPlanId;
  nativeWeeks: number;
  vdotOffset: TwoQProgram['vdotOffset'];
  /** Cells in minutes: the book's minutes stand over the zone caps (D19). */
  byTime?: boolean;
  week: (w: number, peak: number) => FmBookWeek | undefined;
  race: (peak: number) => RaceWeek2Q;
};

/** Phase field by VDOT block (label only, CHOSEN). */
const BLOCK_PHASE: readonly Phase[] = ['II', 'III', 'IV'];
type EDay = { date: IsoDate; strides: boolean; count?: number; durationS?: number };
type RaceDay = keyof RaceWeek2Q['minutes'];
const isEDay = (d: number): d is RaceDay => d !== FM_2Q.raceWeekQ2Day;

/**
 * FM plan from a 2Q program (spec 7.3, Plan 2e-a): book weeks counted back from race day, the band chosen by the
 * staircase peak P, week km min(p × P, staircase), the book's Q cells cut to the zone caps, E runs fill the week.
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
 * FM plan from book weeks counted back from race day (Plans 2e-a…2e-c): week km min(p × P, staircase), sessions on the
 * long-run day and three days later cut to the zone caps, the race week by minutes, E runs fill the week.
 */
export const generateFm = (input: PlanInput, program: FmSource): Plan => {
  const runs = input.runsPerWeek;
  const calendar = fmCalendar(input.today, input.raceDate);
  const n = calendar.weeks.length;
  const level = (i: number) => levelAt(input.currentKmPerWeek, runs, i);
  const peak = level(n - 1);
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
    const q1Date = addDays(winStart, (input.longRunDay - weekday(winStart) + 7) % 7);
    const longCap = (date: IsoDate, weekKm: number) =>
      longRunKm({ goal: 'FM', weekKm, eSlowSecPerKm: paces.E.slow, longestRecentKm: longestRecentKm(longs, date, input) });
    const sessions: Session[] = [];
    let km: number;
    let noQ = false;

    if (w === 1) {
      // Race week: E runs by the book's minutes on the days kept by runs/week, day 5 the band's Q2 cell.
      const keep = FM_2Q.raceWeekKeep.filter((d) => !isEDay(d) || race.minutes[d] !== undefined).slice(0, runs);
      for (const d of keep.filter(isEDay)) {
        const min = race.minutes[d];
        if (min === undefined) continue;
        sessions.push(...bookEasyRun(addDays(input.raceDate, -d), kmForMinutes(min, paces.E.slow), minE, min * 60));
      }
      const eKm = sessions.reduce((a, s) => a + sessionKm(s), 0);
      const qDate = addDays(input.raceDate, -FM_2Q.raceWeekQ2Day);
      // D10: the day-5 cell is cut by the caps of the race week's total km (E + the cell). Start from the uncut cell
      // and shrink the week km until the cut cell's week holds it, so the caps used never exceed the week's km.
      const build = (weekKm: number) => fmSession(race.q2, { weekKm, paces, longCapKm: longCap(qDate, weekKm), byTime: !!program.byTime });
      let weekKm = Number.MAX_SAFE_INTEGER;
      let q2 = build(weekKm);
      for (;;) {
        const total = Math.floor(eKm + (q2.kind === 'easy' ? minE : sessionKm({ date: qDate, kind: q2.kind, steps: q2.steps })));
        if (total >= weekKm) break;
        weekKm = total;
        q2 = build(weekKm);
      }
      sessions.push(...(q2.kind === 'easy'
        ? [{ date: qDate, kind: 'easy' as const, steps: [{ zone: 'E' as const, distanceM: minE * 1000 }] }]
        : [{ date: qDate, kind: q2.kind, steps: q2.steps, ...(q2.optional ? { optional: true as const } : {}) }]));
      km = Math.floor(sessions.reduce((a, s) => a + sessionKm(s), 0));
      sessions.push(fmRaceSession(input.raceDate));
    } else {
      const cells = isBase ? undefined : program.week(w, peak);
      noQ = !!cells?.noQ;
      km = cells ? Math.floor(Math.min(cells.p * peak, level(cw.index))) : level(cw.index);
      if (cw.days < 7) km = Math.floor((km * cw.days) / 7);
      const strides = w > FM_2Q.strides.noneFromWeek && !cells?.noStrides;
      const eDay = (date: IsoDate, withStrides: boolean): EDay => ({ date, strides: withStrides, count: FM_2Q.strides.count, durationS: FM_2Q.strides.durationS });
      const after = (days: number) => addDays(winStart, (daysBetween(winStart, q1Date) + days) % 7);
      const slotDate = { long: q1Date, day4: after(FM_2Q.q2AfterQ1Days), day5: after(FM_CYCLE5.fastOffset) };
      const qs = (cells?.sessions ?? []).map((c) => [slotDate[c.slot], c] as const).filter(([d]) => d >= cw.start && d <= end);

      // The week's sessions for a budget of `budget` km: the book cells, then E runs filling what is left.
      const build = (budget: number): Session[] => {
        const out: Session[] = [];
        const eRuns: EDay[] = [];
        for (const [date, { cell, raceSlot }] of qs) {
          const ctx: FmCtx = { weekKm: budget, paces, longCapKm: longCap(date, budget), byTime: !!program.byTime };
          const s = typeof cell === 'function' ? cell(ctx) : fmSession(cell, ctx);
          if (s.kind === 'easy') eRuns.push(eDay(date, strides));
          else out.push({ date, kind: s.kind, steps: s.steps, ...(s.optional ? { optional: true as const } : {}), ...(raceSlot ? { raceSlot } : {}) });
        }
        const taken = new Set(qs.map(([d]) => d));
        const free = Array.from({ length: cw.days }, (_, i) => addDays(cw.start, i)).filter((d) => !taken.has(d));
        easyDays(free, q1Date, runs - qs.length).forEach((d) => eRuns.push(eDay(d, false)));
        // Strides on the E days nearest Q1 + 1 and Q1 + 6 [DANIELS p320, p355].
        const offsets = strides ? FM_2Q.strides.q1Offsets.slice(0, isBase ? FM_2Q.baseWeekStridesDays : undefined) : [];
        for (const o of offsets) {
          const target = addDays(q1Date, o);
          const dist = (d: IsoDate) => Math.abs(daysBetween(target, d));
          const pick = eRuns.filter((r) => !r.strides).sort((a, b) => dist(a.date) - dist(b.date) || a.date.localeCompare(b.date))[0];
          if (pick) pick.strides = true;
        }
        const used = out.reduce((a, s) => a + sessionKm(s), 0);
        const longRef = out.find((s) => s.kind === 'long') ?? longs.at(-1);
        return [...out, ...easyFill(budget - used, eRuns, minE, easyCapKm(longRef, input))];
      };

      let built = build(km);
      if (program.byTime) {
        // Time plans: the staircase only budgets the E runs; the week's km is what its sessions hold (owner 2026-12-15).
        // E runs that cannot fill the budget shrink it, until the long run's share cap is taken from the real week (as D10).
        for (let real = Math.floor(built.reduce((a, s) => a + sessionKm(s), 0)); real < km; real = Math.floor(built.reduce((a, s) => a + sessionKm(s), 0))) {
          km = real;
          built = build(km);
        }
        km = Math.floor(built.reduce((a, s) => a + sessionKm(s), 0));
      }
      sessions.push(...built);
      longs.push(...built.filter((s) => s.kind === 'long'));
    }

    sessions.sort((a, b) => a.date.localeCompare(b.date));
    const phase = isBase ? 'I' : (BLOCK_PHASE[block] ?? 'IV');
    weeks.push({ index: cw.index, phase, start: cw.start, days: cw.days, km, recovery: noQ, taper: w <= FM_2Q.taperFromWeek, sessions, vdot });
  }

  return fmPlanOf(program.id, input.raceDate, weeks, peak);
};
