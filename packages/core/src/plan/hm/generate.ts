import { RACE_DISTANCE_M } from '../../distances';
import { pacesForVdot } from '../../paces';
import { HM_Q_PER_WEEK, HM_RUNS, HM_SESSIONS, HM_WEEKS, type HmDayCode, type HmWeekSpec } from '../../rules';
import { addDays, daysBetween, lastWeekday, printedKm, sessionKm, weekday } from '../dates';
import { addStridesNear, buildWeek0, easyCapKm, easyDays, easyFill, weekEasyDays, type EDay } from '../fill';
import { KM_EPS, kmForMinutes, longRunKm, minEasyRunKm } from '../limits';
import { easyRun } from '../templates';
import type { IsoDate, Plan, PlanInput, Session, Week } from '../types';
import { hmLevelAt } from '../volume';
import { raceCalendar } from './calendar';
import { hmNativeWeek, hmPhaseLengths } from './pattern';
import { hmSession } from './sessions';

/** A code on its date; `native`: its book week; `long`: the week's long-run-day code. */
type Placed = { date: IsoDate; code: HmDayCode; native: number; long: boolean };

const isTType = (c: HmDayCode) => (HM_RUNS.tTypeCodes as readonly HmDayCode[]).includes(c);
const isQCode = (c: HmDayCode) => typeof c !== 'number' && c !== 'race' && !(HM_RUNS.plainLongCodes as readonly HmDayCode[]).includes(c);
const weekSpec = (native: number): HmWeekSpec => {
  const spec = HM_WEEKS[native];
  if (!spec) throw new RangeError(`No HM week ${native}`);
  return spec;
};

/** Long-run day of plan week `i` (1-based) of `n`, counted back from week 22's, the last long run before the race weeks. */
const longDay = (n: number, i: number, input: PlanInput): IsoDate =>
  addDays(lastWeekday(addDays(input.raceDate, -HM_RUNS.lastLongMinDaysBeforeRace), input.longRunDay), -7 * (n - 2 - i));

/**
 * Every code of the plan on one line of dates, kept by runs/week (spec 7.3, HM_RUNS): weeks 1–21 count from their
 * long-run day; weeks 22–24 count back from the race, one day earlier for a Sunday race so the sessions keep the
 * weekdays of Table 13.3 ("race today or tomorrow", p311).
 */
const placeCodes = (n: number, input: PlanInput): Placed[] => {
  const runs = input.runsPerWeek;
  const sunday = weekday(input.raceDate) === 6 ? 1 : 0;
  const { from, to } = HM_RUNS.phaseIIIFourRunsShift;
  return Array.from({ length: n }, (_, k) => k + 1).flatMap((i): Placed[] => {
    const native = hmNativeWeek(n, i);
    const spec = weekSpec(native);
    const longDate = longDay(n, i, input);
    const codes = spec.fromRace
      ? spec.fromRace.map(([d, code]) => ({
          date: code === 'race' ? input.raceDate : code === 'L22' ? longDate : addDays(input.raceDate, -d - sunday),
          code, native, long: (HM_RUNS.raceAnchorCodes as readonly HmDayCode[]).includes(code),
        }))
      : spec.fromLong.map(([o, code], j) => ({ date: addDays(longDate, runs === 4 && spec.phase === 'III' && o === from ? to : o), code, native, long: j === 0 }));
    if (native === 24 && runs <= HM_RUNS.raceWeekFew.maxRuns) {
      const days = HM_RUNS.raceWeekFew[sunday ? 'sundayRace' : 'otherRace'].slice(0, runs - 2);
      return [...codes.filter((p) => typeof p.code !== 'number'), ...days.map((d) => ({ date: addDays(input.raceDate, -d), code: HM_RUNS.raceWeekFew.min, native, long: false }))];
    }
    if (native === 24) {
      // Race week: T and the race, then E days in the book order until the runs are used.
      const keepE = HM_RUNS.raceWeekEasyOrder.slice(0, runs - 1).map((d) => addDays(input.raceDate, -d - sunday));
      return codes.filter((p) => typeof p.code !== 'number' || keepE.includes(p.date));
    }
    return runs === 3 ? codes.filter((p) => p.long || isTType(p.code)) : codes;
  }).sort((a, b) => a.date.localeCompare(b.date));
};

/** E days of week 23 with 3–4 runs: each on the free day with the fewest `runDays` next to it (a day listed twice counts double). */
const spreadDays = (free: IsoDate[], runDays: IsoDate[], anchor: IsoDate, count: number): IsoDate[] => {
  const days: IsoDate[] = [];
  while (days.length < Math.min(count, free.length)) {
    const near = (d: IsoDate) => [...runDays, ...days].filter((r) => Math.abs(daysBetween(r, d)) === 1).length;
    const left = free.filter((d) => !days.includes(d));
    const least = Math.min(...left.map(near));
    days.push(...easyDays(left.filter((d) => near(d) === least), anchor, 1));
  }
  return days;
};

/** A Q that goes first when a week holds too much: not the long-run day's. */
const isSpareQ = (p: Placed) => isQCode(p.code) && !p.long;

/** The codes of one calendar week; where two phases meet it can hold too many Q: the earliest besides the long-run day's go. */
const weekCodes = (timeline: Placed[], start: IsoDate, end: IsoDate, runs: number): Placed[] => {
  const codes = timeline.filter((p) => p.date >= start && p.date <= end);
  const over = codes.filter((p) => isQCode(p.code)).length - (runs === 3 ? HM_Q_PER_WEEK.threeRuns : HM_Q_PER_WEEK.max);
  const drop = over > 0 ? codes.filter(isSpareQ).slice(0, over) : [];
  return codes.filter((p) => !drop.includes(p));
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
  const timeline = placeCodes(n, input);
  const stridesOn = calendar.weeks.flatMap(({ index }) => (weekSpec(hmNativeWeek(n, index)).stridesOn ?? []).map(([o, count]) => ({ date: addDays(longDay(n, index, input), o), count })));
  const weeks: Week[] = calendar.week0 ? [buildWeek0(calendar.week0, input, minE)] : [];

  for (const cw of calendar.weeks) {
    const native = hmNativeWeek(n, cw.index);
    const spec = weekSpec(native);
    const end = addDays(cw.start, cw.days - 1);
    const codes = weekCodes(timeline, cw.start, end, input.runsPerWeek);
    let placed = codes.filter((p) => p.date !== input.today); // nothing hard on the day the plan is made (`weekEasyDays`)

    let km = cw.index <= lastII ? hmLevelAt(input.currentKmPerWeek, input.runsPerWeek, cw.index) : peak;
    if (native === 23) km = Math.floor(HM_RUNS.week23Share * peak);
    if (cw.days < 7) km = Math.floor((km * cw.days) / 7);

    const sessions: Session[] = [];
    const stride = { durationS: HM_SESSIONS.stridesS, ...(spec.phase === 'I' ? { restS: HM_SESSIONS.phaseIStridesRestS } : {}) };
    const eRuns: EDay[] = [];
    // Race week: E runs by the book's minutes plus its 3 × 1600 m; its T is sized by the peak week.
    const raceE = placed.filter((p) => typeof p.code === 'number').map((p) => kmForMinutes(p.code as number, eSlow));
    if (native === 24) km = Math.floor(raceE.reduce((a, b) => a + b, 0) + (HM_SESSIONS.raceT.reps * HM_SESSIONS.raceT.repM) / 1000);

    const anchor = lastWeekday(end, input.longRunDay);
    const longNative = placed.find((p) => p.long)?.native;
    const longCapKm = longRunKm({ goal: 'HM', weekKm: km, eSlowSecPerKm: eSlow, longestRecentKm: input.longestRunKm, hmPhaseI: longNative !== undefined && weekSpec(longNative).phase === 'I' });

    // The printed amounts run uncut from a 48 km peak, when they and one 30-min E run fit in the week's km.
    const ctx = { weekKm: native === 24 ? peak : km, paces, vdot: input.vdot, longCapKm };
    const hardKm = ({ code, date }: Placed, asPrinted: boolean): number => {
      if (code === 'race' || typeof code === 'number') return 0;
      const s = hmSession(code, { ...ctx, printed: asPrinted });
      return s.kind === 'easy' ? 0 : printedKm({ date, ...s });
    };
    // Before a Sunday race, week 23 holds race week's first 45-min run: that is its E run.
    const eRunKm = raceE.length ? raceE.reduce((a, b) => a + b, 0) : minE;
    const hardSum = (asPrinted: boolean) => placed.reduce((sum, p) => sum + hardKm(p, asPrinted), 0);
    const fitsPrinted = () => peak >= HM_SESSIONS.printedFromPeakKm && (native === 24 || hardSum(true) + eRunKm <= km);
    let printed = fitsPrinted();
    // Hard sessions longer than a full week's km: the earliest Q besides the long-run day's becomes an E day (owner 2026-12-21).
    while (cw.days === 7 && native !== 24 && hardSum(printed) > km + KM_EPS) {
      const spare = placed.find((p) => isSpareQ(p) && hardKm(p, printed) > 0);
      if (!spare) break;
      placed = placed.filter((p) => p !== spare);
      printed = fitsPrinted();
    }

    for (const { date, code } of placed) {
      if (code === 'race') sessions.push({ date, kind: 'race', steps: [{ zone: 'race', distanceM: RACE_DISTANCE_M.HM }] });
      else if (typeof code === 'number') sessions.push({ date, kind: 'easy', steps: easyRun(kmForMinutes(code, eSlow), false) });
      else {
        const s = hmSession(code, { ...ctx, printed });
        if (s.kind === 'easy') eRuns.push({ date, strides: native < HM_RUNS.noStridesFromWeek, ...stride });
        else sessions.push({ date, ...s });
      }
    }
    if (native === 24) {
      // A T below its floor becomes a 30-min E run (no strides in race week).
      eRuns.forEach((r) => sessions.push({ date: r.date, kind: 'easy', steps: easyRun(minE, false) }));
      eRuns.length = 0;
    }

    // E days up to the runs/week; strides on the first `strides.days` of them (Phase I) or on the days the book marks.
    if (native !== 24) {
      const taken = [...placed, ...codes.filter((p) => p.date === input.today)].map((p) => p.date);
      const free = Array.from({ length: cw.days }, (_, i) => addDays(cw.start, i)).filter((d) => !taken.includes(d));
      // The last run of week 22 counts too, and the 90 min E double: the days next to it are the last choice.
      const near = [...taken, ...placed.filter((p) => p.long).map((p) => p.date), ...(weeks.at(-1)?.sessions.slice(-1) ?? []).map((x) => x.date)];
      const days = (native === 23 && input.runsPerWeek <= HM_RUNS.raceWeekFew.maxRuns
        ? spreadDays(free, near, anchor, input.runsPerWeek - placed.length)
        : weekEasyDays(cw, taken, anchor, input)).sort();
      days.forEach((date, i) => eRuns.push({ date, strides: i < (spec.strides?.days ?? 0), count: spec.strides?.count, ...stride }));
      for (const { date, count } of stridesOn.filter((x) => x.date >= cw.start && x.date <= end)) addStridesNear(eRuns, date, count);
      const used = sessions.reduce((sum, s) => sum + sessionKm(s), 0);
      const longRef = sessions.find((s) => s.kind === 'long');
      // Without a long run this week: the one it would allow, not the last long run or the input's longest run (owner 2026-12-19);
      // in a short first week that is under the 30-min minimum, which would drop every run.
      sessions.push(...easyFill(km - used, eRuns, minE, longRef ? easyCapKm(longRef, input) : Math.max(longCapKm, minE)));
    }
    sessions.sort((a, b) => a.date.localeCompare(b.date));
    // A calendar week can hold the first Q of the next book phase.
    const phase = weekSpec(placed.find((p) => isQCode(p.code))?.native ?? native).phase;
    weeks.push({ index: cw.index, phase, start: cw.start, days: cw.days, km, recovery: false, taper: native >= 23, sessions });
  }

  const longKms = weeks.flatMap((w) => w.sessions.filter((s) => s.kind === 'long').map(sessionKm));
  return { goal: 'HM', raceDate: input.raceDate, weeks, peakKm: peak, maxLongRunKm: longKms.length ? Math.max(...longKms) : 0 };
};
