import { describe, expect, it } from 'vitest';
import {
  addDays, daysBetween, generatePlan, HARD_KINDS, weekday, zoneKm,
  type FmPlanId, type Plan, type PlanInput, type Session, type Weekday,
} from '../../src/index';

/**
 * Every race weekday with every long-run day (spec 7.3, "Week structure" and "Fitting the race date"): no book session is lost,
 * doubled or moved off its day. Lengths step by 9 days, so every start weekday, week 0 and partial week 1 is met.
 */
const DAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const LENGTHS = [...Array.from({ length: 11 }, (_, i) => 84 + 9 * i), 182];
const MONDAY = '2027-05-24';
const TIMEOUT_MS = 60_000;

const profile = (i: Partial<PlanInput> & Pick<PlanInput, 'goal' | 'raceDate' | 'longRunDay'>, days: number): PlanInput => ({
  today: addDays(i.raceDate, -days), goalTimeS: i.goal === 'HM' ? 6000 : 12600, runsPerWeek: 6, currentKmPerWeek: 70, longestRunKm: 21, vdot: 48, ...i,
});
type Day = Session & { before: number };
const daysOf = (p: Plan): Day[] => p.weeks.flatMap((w) => w.sessions).map((s) => ({ ...s, before: daysBetween(s.date, p.raceDate) }));
const trainingWeeks = (p: Plan) => p.weeks.filter((w) => w.index > 0);
const label = (i: PlanInput) => JSON.stringify(i);
/** At most 5 problems in a failure message. */
const none = (problems: string[]) => expect(problems.slice(0, 5), `${problems.length} problems`).toEqual([]);

/** Tables 13.1–13.3 (p303–311): [days after the long-run day, zones]; weeks 22–24 [days before a Saturday race, zones]. `L` = plain long run. */
const phase3 = (long: string, h: string, t: string): [number, string][] => [[0, long], [3, h], [4, t]];
const HM_BOOK: Record<number, [number, string][]> = {
  7: [[0, 'L'], [2, 'R'], [5, 'TR']], 8: [[0, 'L'], [2, 'R'], [5, 'TR']], 9: [[0, 'M'], [3, 'R'], [6, 'TR']],
  10: [[0, 'L'], [2, 'R'], [5, 'TR']], 11: [[0, 'L'], [2, 'R'], [5, 'TR']], 12: [[0, 'M'], [2, 'R'], [5, 'TR']],
  13: phase3('L', 'I', 'T'), 14: phase3('M', 'I', 'TR'), 15: phase3('L', 'I', 'T'), 16: phase3('M', 'I', 'TR'), 17: phase3('L', 'I', 'TR'), 18: phase3('M', 'I', 'TR'),
  19: [[0, 'MT'], [4, 'T']], 20: [[0, 'L'], [4, 'T']], 21: [[0, 'MT'], [4, 'TIR']],
  22: [[17, 'T'], [14, 'M']], 23: [[10, 'T'], [7, 'L']], 24: [[4, 'T']],
};
/** Book weeks of an `n`-week plan: Phase I gives way first, then II, III, IV in turn, each keeping its last weeks. */
const hmBookWeeks = (n: number): number[] => {
  const kept = [6, 6, 6];
  for (let cut = 18 - n, i = 0; cut > 0; cut--, i = (i + 1) % 3) kept[i] = (kept[i] as number) - 1;
  const base = Array.from({ length: Math.max(0, n - 18) }, () => 1); // Phase I and extra base weeks: a plain long run
  return [...base, ...kept.flatMap((len, i) => Array.from({ length: len }, (_, k) => 6 * (i + 2) - len + 1 + k))];
};
/** The book's sessions on one line of dates: [days before the race, zones, book week, on the long-run day]. */
const hmBookDays = (n: number, input: PlanInput): { before: number; zones: string; week: number; long: boolean }[] => {
  const sunday = weekday(input.raceDate) === 6 ? 1 : 0;
  let lastLong = 20;
  while (weekday(addDays(input.raceDate, -lastLong)) !== input.longRunDay) lastLong++;
  const weeks = hmBookWeeks(n);
  return weeks.flatMap((week, k) => {
    const long = lastLong + 7 * (n - 3 - k);
    if (week === 22) return [{ before: lastLong, zones: 'L', week, long: true }, ...(HM_BOOK[22] ?? []).map(([d, zones]) => ({ before: d + sunday, zones, week, long: false }))];
    if (week > 22) return (HM_BOOK[week] ?? []).map(([d, zones]) => ({ before: d + sunday, zones, week, long: false }));
    return (HM_BOOK[week] ?? [[0, 'L']]).map(([o, zones], j) => ({ before: long - o, zones, week, long: j === 0 }));
  });
};
/** Zones run by distance: strides are timed only. */
const zonesOf = (s: Session): string => (['T', 'M', 'I', 'R'] as const).filter((z) => zoneKm(s, z) > 0).sort().join('');
const sorted = (zones: string) => [...zones].sort().join('');

describe('HM: every race weekday × long-run day', () => {
  const grid = DAYS.flatMap((r) => DAYS.flatMap((longRunDay) => LENGTHS.flatMap((days) => ([5, 7] as const).map((runsPerWeek) =>
    profile({ goal: 'HM', raceDate: addDays(MONDAY, r), longRunDay, runsPerWeek }, days)))));

  it('runs each printed session on its book day, in the book order, and nothing hard besides; the last long run is 20 to 26 days before the race', () => {
    const problems: string[] = [];
    for (const input of grid) {
      const plan = generatePlan(input);
      const all = daysOf(plan);
      const weeks = trainingWeeks(plan);
      const first = daysBetween(weeks[0]?.start ?? '', input.raceDate);
      const book = hmBookDays(weeks.length, input).filter((b) => b.before <= first);
      for (const [k, b] of book.entries()) {
        const prev = book[k - 1];
        if (prev && prev.before <= b.before) problems.push(`order ${prev.week}/${b.week} ${label(input)}`);
        const s = all.find((x) => x.before === b.before);
        const ok = b.zones === 'L' ? s?.kind === 'long' && zonesOf(s) === '' : !!s && zonesOf(s) === sorted(b.zones);
        if (ok) continue;
        // Limits use the week's km, scaled in a partial week 1: a session under its floor is an E run with strides (spec 7.3).
        if ((weeks[0]?.days ?? 7) < 7 && b.before > first - (weeks[0]?.days ?? 0) && s?.kind === 'easy' && s.steps.some((x) => x.zone === 'R')) continue;
        // Where two phases meet a week may hold a 4th Q: the earliest one besides the long-run day's becomes an E day (spec 7.3).
        const start = weeks.find((w) => b.before <= daysBetween(w.start, input.raceDate) && b.before > daysBetween(addDays(w.start, w.days), input.raceDate));
        const from = daysBetween(start?.start ?? '', input.raceDate);
        const q = book.filter((x) => x.zones !== 'L' && x.before <= from && x.before > from - (start?.days ?? 0));
        const dropped = q.length > 3 && q.find((x) => !x.long) === b && (!s || s.kind === 'easy');
        if (!dropped) problems.push(`book week ${b.week} ${b.zones} on day -${b.before}: ${s ? `${s.kind} ${zonesOf(s)}` : 'nothing'} ${label(input)}`);
      }
      for (const s of all) if (s.kind !== 'easy' && s.kind !== 'race' && !book.some((b) => b.before === s.before)) problems.push(`not in the book: ${s.kind} on day -${s.before} ${label(input)}`);
      // The 90 min E of week 23 is 7 or 8 days before the race.
      const last = all.filter((s) => s.kind === 'long' && s.before > 8).at(-1);
      if (!last || last.before < 20 || last.before > 26 || weekday(last.date) !== input.longRunDay) problems.push(`last long run on day -${last?.before} ${label(input)}`);
    }
    none(problems);
  }, TIMEOUT_MS);
});

describe('FM: every race weekday × long-run day', () => {
  const PLANS: readonly { fmPlan: FmPlanId; km: number; maxWeeks?: number }[] = [
    { fmPlan: 'basic', km: 40 }, { fmPlan: '2Q', km: 70 }, { fmPlan: 'cycle4', km: 70 }, { fmPlan: 'cycle5', km: 70 },
    { fmPlan: 'final12', km: 100, maxWeeks: 17 }, { fmPlan: 'final18', km: 130 }, { fmPlan: 'final18Time', km: 130 },
  ];
  const lengths = (maxWeeks = 26) => LENGTHS.filter((d) => d < 7 * (maxWeeks + 1));
  const hard = (all: Day[]) => all.filter((s) => HARD_KINDS.includes(s.kind) && s.kind !== 'race');
  /** Zone, reps and minutes of a session, without the km the volume sets. */
  const shape = (s: Session) => `${s.kind} ${s.steps.map((x) => `${x.repeat ?? 1}${x.zone}${x.durationS ?? ''}`).join('+')}`;

  it.each(PLANS)('$fmPlan: one session a day, 2 E days between hard ones, and each book week holds the sessions it holds when the long run is on the race weekday', ({ fmPlan, km, maxWeeks }) => {
    const problems: string[] = [];
    for (const r of DAYS) for (const days of lengths(maxWeeks)) {
      const plan = (longRunDay: Weekday) => {
        const input = profile({ goal: 'FM', fmPlan, raceDate: addDays(MONDAY, r), longRunDay, currentKmPerWeek: km, longestRunKm: Math.round(km * 0.3) }, days);
        return { input, plan: generatePlan(input) };
      };
      const book = trainingWeeks(plan(r).plan);
      for (const longRunDay of DAYS) {
        const { input, plan: p } = plan(longRunDay);
        const all = daysOf(p);
        const dates = all.map((s) => s.date);
        if (new Set(dates).size !== dates.length) problems.push(`two sessions a day ${label(input)}`);
        // Basic weeks 18–10 are the A–E days, a day apart (Table 14.2); the 5-week cycle runs T and R / I on consecutive days (Table 14.5).
        const spaced = hard(all).filter((s) => fmPlan !== 'basic' || s.before <= 63);
        for (const [k, s] of spaced.entries()) {
          const prev = spaced[k - 1];
          const gap = prev ? prev.before - s.before : 9;
          const tThenFast = fmPlan === 'cycle5' && !!prev && zonesOf(prev) === 'T' && ['I', 'R', 'IR'].includes(zonesOf(s));
          if (gap < 3 && !(tThenFast && gap === 1)) problems.push(`hard on day -${prev?.before} and -${s.before} ${label(input)}`);
        }
        // A partial first week keeps only its own days.
        for (const [k, w] of trainingWeeks(p).entries()) {
          if (w.days < 7) continue;
          const want = hard(daysOf({ ...p, weeks: [book[k] as Plan['weeks'][number]] })).map(shape).sort();
          const got = hard(daysOf({ ...p, weeks: [w] })).map(shape).sort();
          if (want.join() !== got.join()) problems.push(`week ${w.index}: ${got.join(' | ')} instead of ${want.join(' | ')} ${label(input)}`);
        }
      }
    }
    none(problems);
  }, TIMEOUT_MS);
});
