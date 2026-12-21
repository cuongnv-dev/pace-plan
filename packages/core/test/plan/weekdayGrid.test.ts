import { describe, expect, it } from 'vitest';
import {
  addDays, daysBetween, generatePlan, HARD_KINDS, pacesForVdot, sessionMinutes, weekday, zoneKm,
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
      const book = hmBookDays(weeks.length, input).filter((b) => b.before <= first && b.before < daysBetween(input.today, input.raceDate)); // nothing hard on the day the plan is made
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

  it.each(PLANS)('$fmPlan: one line of dates: every book session stands as many days earlier as the long-run day is before the race weekday', ({ fmPlan, km, maxWeeks }) => {
    const problems: string[] = [];
    for (const r of DAYS) for (const days of lengths(maxWeeks)) {
      const plan = (longRunDay: Weekday) => {
        const input = profile({ goal: 'FM', fmPlan, raceDate: addDays(MONDAY, r), longRunDay, currentKmPerWeek: km, longestRunKm: Math.round(km * 0.3) }, days);
        return { input, plan: generatePlan(input) };
      };
      const sameDay = daysOf(plan(r).plan);
      for (const longRunDay of DAYS) {
        const { input, plan: p } = plan(longRunDay);
        const all = daysOf(p);
        const dates = all.map((s) => s.date);
        if (new Set(dates).size !== dates.length) problems.push(`two sessions a day ${label(input)}`);
        // Basic weeks 18–10 are the A–E days, a day apart (Table 14.2); the 5-week cycle runs T and R / I on consecutive days (Table 14.5).
        const earlier = (r - longRunDay + 7) % 7;
        const spaced = hard(all).filter((s) => fmPlan !== 'basic' || s.before <= 63 + earlier);
        for (const [k, s] of spaced.entries()) {
          const prev = spaced[k - 1];
          const gap = prev ? prev.before - s.before : 9;
          const tThenFast = fmPlan === 'cycle5' && !!prev && zonesOf(prev) === 'T' && ['I', 'R', 'IR'].includes(zonesOf(s));
          if (gap < 3 && !(tThenFast && gap === 1)) problems.push(`hard on day -${prev?.before} and -${s.before} ${label(input)}`);
        }
        // Race week counts back from the race; the book weeks before it move together. The day the plan is made is never hard.
        const week1 = trainingWeeks(p)[0] as Plan['weeks'][number];
        const first = daysBetween(week1.start, input.raceDate); // week 0 before it is E only
        const partial = (before: number) => week1.days < 7 && before > daysBetween(addDays(week1.start, week1.days), input.raceDate);
        const book = hard(sameDay).map((s) => ({ ...s, before: s.before > 7 ? s.before + earlier : s.before })).filter((s) => s.before <= first && s.before < days);
        // The 5-week cycle sizes its sessions by the week's km, and the 110% rule may cut a Basic long run.
        const seen = (s: Session) => (fmPlan === 'cycle5' || (fmPlan === 'basic' && s.kind === 'long') ? `${s.kind} ${zonesOf(s)}` : shape(s));
        for (const b of book) {
          const s = all.find((x) => x.before === b.before);
          // The 5-week cycle sizes its sessions by the week's km: under its floor in a short first week, an E run with strides.
          if (fmPlan === 'cycle5' && partial(b.before) && s?.kind === 'easy') continue;
          if (!s || seen(s) !== seen(b)) problems.push(`day -${b.before}: ${s ? seen(s) : 'nothing'} instead of ${seen(b)} ${label(input)}`);
        }
        for (const s of hard(all)) {
          if (s.before === days) problems.push(`hard on the day the plan is made ${label(input)}`);
          if (!book.some((b) => b.before === s.before) && !partial(s.before)) problems.push(`not in the book: ${seen(s)} on day -${s.before} ${label(input)}`);
        }
      }
    }
    none(problems);
  }, TIMEOUT_MS);

  it.each(PLANS)('$fmPlan, Sunday race and Saturday long run: the last book week starts 15 days before the race, and from there no two runs of 90 min on consecutive days', ({ fmPlan, km }) => {
    const input = profile({ goal: 'FM', fmPlan, raceDate: addDays(MONDAY, 6), longRunDay: 5, currentKmPerWeek: km, longestRunKm: Math.round(km * 0.3) }, 7 * 17);
    const plan = generatePlan(input);
    // Final 18 km has one session in book week 2, the 4-week cycle none: its last ones are in week 3.
    const last = { basic: [15, 12], '2Q': [15, 12], cycle5: [15, 12], final12: [15, 12], final18Time: [15, 12], final18: [19, 12], cycle4: [22, 19] }[fmPlan as string];
    expect(hard(daysOf(plan)).map((s) => s.before).filter((d) => d > 7).slice(-2)).toEqual(last);
    const long = plan.weeks.flatMap((w) => w.sessions.map((s) => ({ s, paces: pacesForVdot(w.vdot ?? input.vdot) })))
      .filter(({ s, paces }) => s.kind !== 'race' && daysBetween(s.date, input.raceDate) <= 15 && sessionMinutes(s, paces).max >= 90).map(({ s }) => s.date);
    // Final 18 by time fills 130 km with six runs a week, every one near 90 min.
    if (fmPlan !== 'final18Time') expect(long.filter((d) => long.includes(addDays(d, 1)))).toEqual([]);
  });

  it('2Q: two E days with strides in every week of six runs up to 4 weeks before the race, also where two book weeks meet', () => {
    const problems: string[] = [];
    let seen = 0;
    for (const r of DAYS) for (const longRunDay of DAYS) {
      const input = profile({ goal: 'FM', fmPlan: '2Q', raceDate: addDays(MONDAY, r), longRunDay }, 7 * 18 + 1);
      const weeks = trainingWeeks(generatePlan(input));
      for (const w of weeks.slice(0, -3)) {
        if (w.sessions.length < 6) continue; // too few km: the last E run is dropped, with its strides
        seen++;
        const strided = w.sessions.filter((s) => s.kind === 'easy' && s.steps.some((x) => x.zone === 'R' && x.durationS === 20)).length;
        if (strided !== 2) problems.push(`week ${w.index}: ${strided} ${label(input)}`);
      }
    }
    none(problems);
    expect(seen).toBeGreaterThan(49 * 10);
  });

  it('Basic: the 6th run repeats the run/walk of its own book week, also where two book weeks meet', () => {
    const problems: string[] = [];
    let seen = 0;
    for (const r of DAYS) for (const longRunDay of DAYS) {
      const earlier = (r - longRunDay + 7) % 7;
      const input = profile({ goal: 'FM', fmPlan: 'basic', raceDate: addDays(MONDAY, r), longRunDay, currentKmPerWeek: 30, longestRunKm: 10 }, 7 * 18 + 1);
      const all = daysOf(generatePlan(input));
      for (let b = 17; b >= 11; b--) {
        const q1 = 14 + earlier + 7 * (b - 2); // first day of book week b; A is on the day after, B two days after, days 0 and 4 are free
        const copied = shape(all.find((s) => s.before === q1 - (b === 12 || b === 13 ? 2 : 1)) as Session); // weeks 13–12: A holds T, so B
        for (const s of all.filter((x) => x.before === q1 || x.before === q1 - 4)) {
          seen++;
          if (shape(s) !== copied) problems.push(`book week ${b}, day -${s.before}: ${shape(s)} instead of ${copied} ${label(input)}`);
        }
      }
    }
    none(problems);
    expect(seen).toBeGreaterThan(49 * 6);
  });

  it('Basic runs A to E in the printed order for every race weekday and long-run day (Table 14.2)', () => {
    const problems: string[] = [];
    for (const r of DAYS) for (const longRunDay of DAYS) {
      const input = profile({ goal: 'FM', fmPlan: 'basic', raceDate: addDays(MONDAY, r), longRunDay, runsPerWeek: 5, currentKmPerWeek: 30, longestRunKm: 10 }, 7 * 18);
      const all = daysOf(generatePlan(input));
      const day = 14 + ((r - longRunDay + 7) % 7) + 7 * (15 - 2); // first day of book week 15, whose A, C and E differ
      const reps = all.filter((s) => s.before <= day && s.before > day - 7).map((s) => `${day - s.before}: ${s.steps[0]?.repeat} × ${(s.steps[0]?.durationS ?? 0) / 60}`);
      if (reps.join() !== ['1: 4 × 5', '2: 4 × 5', '3: 10 × 2', '5: 10 × 2', '6: 5 × 4'].join()) problems.push(`race ${r}, long run ${longRunDay}: ${reps}`);
    }
    none(problems);
  });
});
