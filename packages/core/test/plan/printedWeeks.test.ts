import { describe, expect, it } from 'vitest';
import {
  addDays, daysBetween, generatePlan, pacesForVdot, printedKm, sessionKm, validatePlan, weekday,
  type FmPlanId, type Plan, type PlanInput, type RunsPerWeek, type Session, type Step, type Violation, type ViolationRule, type Week, type Weekday, type ZonePaces,
} from '../../src/index';
import { FINAL18_KM, FINAL18_RACE_KM, FINAL18_RACE_TIME, FINAL18_TIME } from '../../src/plan/fm/final18Tables';
import { TABLE_2Q, TABLE_4W, TABLE_F12, type Cell, type RaceWeek2Q, type Rec, type Rep } from '../../src/plan/fm/tables';

/**
 * The weeks a runner gets against the book's cells, read here a second time: nothing of `fmSession`, `hmSession` or `suggestFmPlan` is used
 * for an expected value, and `validatePlan` is itself under test (last block). The wide grid, one plan kind a process:
 * `PRINTED_WIDE=2Q npx vitest run test/plan/printedWeeks.test.ts` (2Q, cycle4, final12, final18, final18Time or HM)
 */
declare const process: { env: Record<string, string | undefined> }; // core has no Node types
const WIDE = process.env.PRINTED_WIDE;
const TIMEOUT_MS = WIDE ? 300_000 : 10_000;

// ---- One line per rep: "zone size rest-after", so a rep group and its last rest read the same however they are stored. ----
type Rep1 = { z: string; m: number; s?: number; rest: string };
const text = (r: Rep1) => `${r.z} ${r.s ? `${r.s}s/` : ''}${r.m}m${r.rest && ` (${r.rest})`}`;
const flat = (steps: Step[]): string[] => steps.flatMap((st) => Array.from({ length: st.repeat ?? 1 }, () => text({
  z: st.zone, m: st.distanceM ?? 0, s: st.durationS,
  rest: st.recoveryS !== undefined ? `${st.recovery} ${st.recoveryS}s` : st.recoveryM ? `jog ${st.recoveryM}m` : '', // a timed jog also holds its metres
})));

/** Book miles and km to 100 m; timed M, T, I, R at the zone's pace; timed E at the slow end, whole metres in a cell, up to 0.5 km for a whole E run. */
const miles = (mi: number) => Math.round(mi * 16.09) * 100;
const halfKmUp = (min: number, pace: number) => Math.ceil((min * 60) / pace / 0.5 - 1e-9) * 500;
const metresIn = (min: number, pace: number) => Math.floor(((min * 60) / pace) * 1000);
const restText = (rec: Rec) => ('restMin' in rec ? `rest ${rec.restMin * 60}s` : 'jogMin' in rec ? `jog ${rec.jogMin * 60}s` : `jog ${rec.jogM}m`);

const expand = (cell: Cell, paces: ZonePaces): string[] => {
  const out: Rep1[] = [];
  const timed = (z: 'M' | 'T' | 'I' | 'R', min: number, rest: string): Rep1 => ({ z, m: metresIn(min, paces[z]), s: min * 60, rest });
  const size = (rep: Rep) => ('mi' in rep ? miles(rep.mi) : 'km' in rep ? rep.km * 1000 : 'm' in rep ? rep.m : 0);
  for (const p of cell.pieces) {
    if ('rest' in p) (out.at(-1) as Rep1).rest = `rest ${p.rest * 60}s`; // the printed rest is the one after the last rep
    else if ('x' in p) {
      // T reps with no printed rest: 1 min per 5 min of rep, whole minutes (p354).
      const own = p.rep.z === 'T' ? `rest ${Math.floor(((size(p.rep) / 1000) * paces.T) / 300) * 60}s` : '';
      const rest = p.rec ? restText(p.rec) : own;
      for (let i = 0; i < p.x; i++) out.push('min' in p.rep ? timed(p.rep.z, p.rep.min, rest) : { z: p.rep.z, m: size(p.rep), rest });
    } else if ('tMin' in p) p.tMin.forEach((min) => out.push(timed('T', min, `rest ${p.restMin * 60}s`)));
    else if ('totalMin' in p) for (let t = p.repMin; t <= p.totalMin; t += p.repMin) out.push(timed(p.z, p.repMin, `jog ${p.jogMin * 60}s`));
    else if (p.z === 'L') throw new Error('a long run is not expanded');
    else if ('min' in p) out.push(p.z === 'E' ? { z: 'E', m: metresIn(p.min, paces.E.slow), s: p.min * 60, rest: '' } : timed('M', p.min, ''));
    else out.push({ z: p.z, m: 'km' in p ? p.km * 1000 : miles(p.mi), rest: '' });
  }
  return out.map(text);
};
/** A cell as the runner should see it: a long run at the least of the printed km, the printed minutes and 150 min, down to 0.5 km; else its pieces. */
const bookLine = (cell: Cell, paces: ZonePaces, raceSlot?: true): string => {
  const marks = `${cell.optional ? ' optional' : ''}${raceSlot ? ' raceSlot' : ''}`;
  const l = cell.pieces.find((p) => 'z' in p && p.z === 'L') as { km?: number; maxMin?: number; min?: number } | undefined;
  if (!l) return `quality${marks}: ${expand(cell, paces).join(' + ')}`;
  const km = Math.min(l.km ?? Infinity, (Math.min(l.min ?? 150, l.maxMin ?? 150, 150) * 60) / paces.E.slow);
  return `long${marks}: E ${Math.floor(km * 2 + 1e-9) * 500}m`;
};
const planLine = (s: Session) => `${s.kind}${s.optional ? ' optional' : ''}${s.raceSlot ? ' raceSlot' : ''}: ${flat(s.steps).join(' + ')}`;

// ---- The book weeks of each FM plan, by weeks to race. ----
type BookWeek = { p: number; vdot: number; sessions: { day: 0 | 3; cell: Cell; raceSlot?: true }[]; race?: RaceWeek2Q };
/** Band tops as printed; the gaps between bands go down (65, 162 km). */
const BAND_TOP = [65, 89, 113, 137, 162, 194, Infinity];
const bandNo = (peak: number) => BAND_TOP.findIndex((top) => peak <= top);
const offsetOf = (plan: FmPlanId, w: number) =>
  plan === '2Q' ? (w > 12 ? -2 : w > 6 ? -1 : 0) : plan === 'cycle4' ? (w > 18 ? -3 : w > 10 ? -2 : -1) : 0;
const NATIVE = { '2Q': 18, cycle4: 26, final12: 12, final18: 18, final18Time: 18 } as const;
type Printed = keyof typeof NATIVE;

const bookWeek = (plan: Printed, w: number, peak: number): BookWeek => {
  const vdot = offsetOf(plan, w);
  if (plan === 'final18' || plan === 'final18Time') {
    if (w === 1) return { p: 1, vdot, sessions: [], race: plan === 'final18' ? FINAL18_RACE_KM : FINAL18_RACE_TIME };
    const wk = (plan === 'final18' ? FINAL18_KM : FINAL18_TIME)[19 - w];
    if (!wk) throw new Error(`no week ${w}`);
    return { p: wk.p, vdot, sessions: wk.sessions.map((s) => ({ day: s.slot === 'long' ? 0 : 3, cell: s.cell, raceSlot: s.raceSlot })) };
  }
  const band = (plan === '2Q' ? TABLE_2Q : plan === 'cycle4' ? TABLE_4W : TABLE_F12)[plan === 'final12' ? 0 : bandNo(peak)];
  if (!band) throw new Error('no band');
  if (w === 1) return { p: 1, vdot, sessions: [], race: band.race };
  const wk = band.weeks[w];
  if (!wk) throw new Error(`no week ${w}`);
  return { p: wk.p, vdot, sessions: 'noQ' in wk ? [] : [{ day: 0, cell: wk.q1 }, { day: 3, cell: wk.q2 }] };
};

/** The FM staircase (spec 7.3): + min(1.6 km × runs, 16 km, 10%) every 4 weeks, whole km; the runs cap only stops growth. */
const CAP_KM = { 3: 45, 4: 65, 5: 85, 6: 110, 7: 110 } as const;
const stair = (km: number, runs: RunsPerWeek, week: number): number => {
  let level = Math.floor(km);
  for (let w = 5; w <= week; w += 4) level = Math.max(level, Math.floor(Math.min(level + Math.min(1.6 * runs, 16, 0.1 * level), CAP_KM[runs])));
  return level;
};

/**
 * P (p320, spec 7.3): the staircase in the last week the table prints at its largest fraction. That is book week 5 in 2Q's two lowest bands and
 * week 6 in the others, week 6 in the 4-week cycle up to 162 km and week 8 above, week 6 in Final 12 and Final 18 by km, week 4 by time.
 */
const longestWeek = (plan: Printed, km: number, runs: RunsPerWeek): number => {
  const at = (w: number) => stair(km, runs, NATIVE[plan] + 1 - w);
  if (plan === '2Q') return at(5) <= 89 ? at(5) : at(6);
  if (plan === 'cycle4') return at(6) <= 162 ? at(6) : at(8);
  return at(plan === 'final18Time' ? 4 : 6);
};

const RACE = '2027-05-02'; // a Sunday
const fmInput = (plan: Printed, currentKmPerWeek: number, vdot: number, runsPerWeek: RunsPerWeek, longRunDay: Weekday = 6): PlanInput => ({
  goal: 'FM', fmPlan: plan, raceDate: RACE, goalTimeS: 4 * 3600,
  // Made the day before its first book week, as the day a plan is made is never hard; the 26 weeks of the 4-week cycle are the longest plan.
  today: addDays(RACE, -7 * NATIVE[plan] - (NATIVE[plan] === 26 ? 0 : 1)), runsPerWeek, longRunDay,
  currentKmPerWeek, longestRunKm: Math.min(32, currentKmPerWeek / 2), vdot, fastWorkouts6w: true, consistentWeeks: '6+',
});

/** Every difference between the plan and the book's cells on the days of spec 7.3, week by week. */
const differences = (input: PlanInput & { fmPlan: Printed }, plan: Plan): string[] => {
  const out: string[] = [];
  const n = NATIVE[input.fmPlan];
  const top = stair(input.currentKmPerWeek, input.runsPerWeek, n);
  const peak = longestWeek(input.fmPlan, input.currentKmPerWeek, input.runsPerWeek);
  // One line of dates: Q1 of book week 2 on the last long-run day at least 14 days before the race, the other weeks count back from it.
  let lastQ1 = 14;
  while (weekday(addDays(input.raceDate, -lastQ1)) !== input.longRunDay) lastQ1++;
  const line = Array.from({ length: n - 1 }, (_, i) => i + 2).flatMap((b) => bookWeek(input.fmPlan, b, peak).sessions.map((s) => ({ ...s, date: addDays(input.raceDate, s.day - lastQ1 - 7 * (b - 2)) })));
  const weeks = plan.weeks.filter((w) => w.index > 0);
  if (plan.peakKm !== peak || weeks.length !== n) out.push(`peak ${plan.peakKm}, expected ${peak}; ${weeks.length} weeks`);
  for (const week of weeks) {
    const w = n + 1 - week.index;
    const book = bookWeek(input.fmPlan, w, peak);
    const paces = pacesForVdot(input.vdot + book.vdot);
    const start = addDays(input.raceDate, -7 * w);
    const diff = (what: string, got: unknown, want: unknown) => {
      if (JSON.stringify(got) !== JSON.stringify(want)) out.push(`week ${w} to race, ${what}\n  book ${JSON.stringify(want)}\n  plan ${JSON.stringify(got)}`);
    };
    diff('start and VDOT', [week.start, week.vdot], [start, input.vdot + book.vdot]);
    const lines = (list: { date: string; line: string }[]) => list.sort((a, b) => a.date.localeCompare(b.date)).map((x) => `${x.date} ${x.line}`);
    const hard = lines(week.sessions.filter((s) => s.kind !== 'easy' && s.kind !== 'race').map((s) => ({ date: s.date, line: planLine(s) })));
    const easy = week.sessions.filter((s) => s.kind === 'easy');
    if (book.race) {
      diff('Q', hard, [`${addDays(input.raceDate, -5)} ${bookLine(book.race.q2, paces)}`]);
      // The days a runner with 5 or 6 runs keeps, in the order of FM_2Q.raceWeekKeep; each at the book's minutes.
      const minutes: Partial<Record<number, number>> = book.race.minutes;
      const kept = [7, 5, 6, 4, 3, 1, 2].filter((d) => d === 5 || minutes[d]).slice(0, input.runsPerWeek).filter((d) => d !== 5 && halfKmUp(minutes[d] ?? 0, paces.E.slow) >= halfKmUp(30, paces.E.slow));
      diff('E runs', easy.map((s) => [daysBetween(s.date, input.raceDate), ...flat(s.steps)]),
        kept.sort((a, b) => b - a).map((d) => [d, text({ z: 'E', m: halfKmUp(minutes[d] ?? 0, paces.E.slow), s: (minutes[d] ?? 0) * 60, rest: '' })]));
      continue;
    }
    diff('Q', hard, lines(line.filter((s) => s.date > input.today && s.date >= start && s.date < addDays(start, 7)).map((s) => ({ date: s.date, line: bookLine(s.cell, paces, s.raceSlot) }))));
    diff('E only on the other days', easy.filter((s) => s.steps[0]?.zone !== 'E' || s.steps.slice(1).some((st) => st.zone !== 'R' || st.durationS !== 20 || st.distanceM)), []);
    if (easy.length + hard.length > input.runsPerWeek) out.push(`week ${w}: ${easy.length + hard.length} runs`);
    const total = week.sessions.reduce((sum, s) => sum + sessionKm(s), 0);
    diff('km', week.km, input.fmPlan === 'final18Time' ? Math.floor(total) : Math.floor(Math.min(book.p * top, stair(input.currentKmPerWeek, input.runsPerWeek, week.index), peak)));
  }
  return out;
};

/** The km a week now that gives `peak` in this plan, if there is one. */
const kmFor = (plan: Printed, peak: number, runs: RunsPerWeek) => Array.from({ length: 181 }, (_, i) => 20 + i).find((km) => longestWeek(plan, km, runs) === peak);
const banded = (plan: Printed) => plan === '2Q' || plan === 'cycle4';

describe('FM weeks hold the book cells as printed (Tables 14.3, 14.4, 14.7, 14.8, 14.9)', () => {
  // The middle of each band; Final 12 and Final 18 have one table for everybody.
  const MIDDLE = [60, 77, 100, 125, 150, 178, 199];
  const cases = (['2Q', 'cycle4'] as const).flatMap((plan) => MIDDLE.map((peak, i) => [plan, i + 1, peak] as const));
  it.each([...cases, ['final12', 1, 100], ['final18', 1, 130], ['final18Time', 1, 130]] as const)('%s band %i, peak near %i km', (plan, band, peak) => {
    const km = [0, 1, -1, 2, -2, 3, -3].map((d) => kmFor(plan, peak + d, 6)).find((x) => x !== undefined);
    const input = { ...fmInput(plan, km as number, 45, 6), fmPlan: plan };
    const made = generatePlan(input);
    if (banded(plan)) expect(bandNo(made.peakKm) + 1).toBe(band);
    expect(differences(input, made)).toEqual([]);
  });

  it('the comparison sees one changed rep, one moved day, one lost mark and one changed rest', () => {
    const input = { ...fmInput('2Q', 77, 45, 6), fmPlan: '2Q' as const };
    const broken = (change: (p: Plan) => void) => { const p = structuredClone(generatePlan(input)); change(p); return differences(input, p).length; };
    const q = (p: Plan) => p.weeks.find((w) => w.index === 2)?.sessions.find((s) => s.optional) as Session; // 17 weeks to race, Q1: bold
    expect(broken(() => undefined)).toBe(0);
    expect(broken((p) => Object.assign(q(p).steps[1] as Step, { distanceM: 4700 }))).toBe(1);
    expect(broken((p) => Object.assign(q(p), { date: addDays(q(p).date, 1) }))).toBe(1);
    expect(broken((p) => { delete q(p).optional; })).toBe(1);
    const rested = (p: Plan) => p.weeks.flatMap((w) => w.sessions).find((s) => s.kind === 'quality' && s.steps.some((st) => st.recoveryS))?.steps.find((st) => st.recoveryS) as Step;
    expect(broken((p) => Object.assign(rested(p), { recoveryS: 61 }))).toBe(1);
  });

  it.runIf(WIDE && WIDE in NATIVE)('wide grid: every band at both edges and the middle, 3 to 6 runs, VDOT 35 to 65, every long-run day', () => {
    const plan = WIDE as Printed;
    const failing: string[] = [];
    const stats: Record<string, number> = { plans: 0, weeks: 0 };
    const peaks = banded(plan) ? BAND_TOP.flatMap((top, i) => { const lo = i ? (BAND_TOP[i - 1] as number) + 1 : 40; const hi = Math.min(top, 200); return [lo, Math.round((lo + hi) / 2), hi]; }) : [40, 60, 80, 100, 125, 130, 150, 175, 200];
    for (const peak of peaks) for (const runs of [3, 4, 5, 6] as const) for (const vdot of [35, 45, 55, 65]) for (const day of [0, 1, 2, 3, 4, 5, 6] as const) {
      const km = [0, 1, -1, 2, -2, 3, -3].map((d) => kmFor(plan, peak + d, runs)).find((x) => x !== undefined && (!banded(plan) || bandNo(longestWeek(plan, x, runs)) === bandNo(peak)));
      if (km === undefined) { stats[`no km for peak ${peak}, ${runs} runs`] = 1; continue; }
      const input = { ...fmInput(plan, km, vdot, runs, day), fmPlan: plan };
      const made = generatePlan(input);
      const d = differences(input, made);
      stats.plans = (stats.plans ?? 0) + 1;
      stats.weeks = (stats.weeks ?? 0) + made.weeks.length;
      if (d.length) failing.push(`${JSON.stringify(input)}\n${d.slice(0, 3).join('\n')}`);
    }
    console.info(plan, JSON.stringify(stats), 'plans with a difference:', failing.length);
    expect(failing.slice(0, 5)).toEqual([]);
  }, TIMEOUT_MS);
});

// ---- Half marathon: the amounts spec 7.3 "HM printed amounts" lists, by book week, on the weekdays of Tables 13.1–13.3. ----
/** The book week (1–24) of plan week `i` of an `n`-week plan, n ≥ 18: Phase I takes what II–IV (6 weeks each) leave. */
const hmBookWeek = (n: number, i: number) => Math.max(1, 24 - (n - i));
const halfKmDown = (min: number, pace: number) => Math.floor((min * 60) / pace / 0.5 + 1e-9) * 500;
type HmPrinted = { week: number; date: string; line: string; m: number };
const hmPrinted = (input: PlanInput, n: number): HmPrinted[] => {
  const { E, M, T, I } = pacesForVdot(input.vdot);
  const runs = input.runsPerWeek;
  const last = addDays(input.raceDate, -20); // the last long run: on the long-run day, 20 days before the race or more
  const l22 = addDays(last, -((weekday(last) - input.longRunDay + 7) % 7));
  const sat = weekday(input.raceDate) === 6 ? addDays(input.raceDate, -1) : input.raceDate; // "race today or tomorrow"
  const e = (m: number): Rep1 => ({ z: 'E', m, rest: '' });
  const ten = e(halfKmUp(10, E.slow)); // warm-up and cool-down
  const t = (min: number, count = 1, rest = ''): Rep1[] => Array.from({ length: count }, () => ({ z: 'T', m: metresIn(min, T), s: min * 60, rest }));
  const m = (min: number): Rep1 => ({ z: 'M', m: halfKmDown(min, M), rest: '' });
  const r = (count: number, metres: number): Rep1[] => Array.from({ length: count }, () => ({ z: 'R', m: metres, rest: `jog ${metres}m` }));
  const hour = e(halfKmDown(60, E.slow));
  const t56 = Math.min(6000, Math.max(5000, halfKmDown(20, T)));
  const thu = runs === 4 ? 5 : 4; // 4 runs: a day between the two Q of Phase III
  // [book week, days after its long-run day, kind, steps, kept with 3 runs]
  const fromLong: [number, number, string, Rep1[], boolean][] = [
    [9, 6, 'quality', [ten, { z: 'T', m: t56, rest: '' }, ...r(4, 200), ten], true],
    [14, thu, 'quality', [ten, ...t(20), ...r(6, 200), ten], true],
    [16, thu, 'quality', [ten, ...t(20), ...r(6, 200), ten], true],
    [18, thu, 'quality', [ten, ...t(20), ...r(4, 200), ten], true],
    [19, 0, 'long', [ten, m(30), ...t(5), m(30)], true],
    [19, 4, 'quality', [ten, ...t(10, 2, 'rest 60s'), hour, ...t(10, 2, 'rest 60s'), ten], true],
    [20, 4, 'quality', [hour, ...t(20), e(halfKmUp(5, E.slow)), ...t(10), e(halfKmUp(5, E.slow)), ...t(5), ten], true],
    [21, 0, 'long', [e(halfKmDown(45, E.slow)), m(30), ...t(20)], true],
    [21, 4, 'quality', [ten, ...t(5, 3, 'rest 60s'), ...Array.from({ length: 3 }, () => ({ z: 'I', m: metresIn(3, I), s: 180, rest: 'jog 120s' })), ...r(3, 400), ten], true],
  ];
  const fromSat: [number, number, string, Rep1[], boolean][] = [
    [22, 14, 'quality', [ten, m(60), ten], false],
    [23, 10, 'quality', [ten, ...t(10, 2, 'rest 120s'), ...t(5, 2, 'rest 60s'), ten], true],
    [23, 7, 'long', [e(halfKmDown(90, E.slow))], true],
    [24, 4, 'quality', [ten, ...Array.from({ length: 3 }, () => ({ z: 'T', m: 1600, rest: 'rest 120s' })), ten], true],
  ];
  const jogs = (steps: Rep1[]) => steps.reduce((a, s, i) => a + s.m + (s.z === 'R' && steps[i + 1]?.z === 'R' ? s.m : 0), 0); // R jogs its own distance; the timed I jogs do not count for the fit (spec 7.3)
  const make = (date: string) => ([week, , kind, steps]: [number, number, string, Rep1[], boolean]) => ({ week, date, line: `${kind}: ${steps.map(text).join(' + ')}`, m: jogs(steps) });
  return [
    ...fromLong.map((x) => make(addDays(l22, -7 * (22 - x[0]) + x[1]))(x)),
    ...fromSat.filter((x) => runs > 3 || x[4]).map((x) => make(addDays(sat, -x[1]))(x)),
  ].filter((x) => hmBookWeek(n, 1) <= x.week);
};

type HmCount = { uncut: number; fallback: number; dropped: number };
/** Each printed session is uncut, or its calendar week is too small for it (spec 7.3), or it is over the Q a week may hold; anything else is a problem. */
const hmCheck = (input: PlanInput, plan: Plan): { problems: string[]; count: HmCount; fallbackWeeks: number[] } => {
  const problems: string[] = [];
  const count = { uncut: 0, fallback: 0, dropped: 0 };
  const fallbackWeeks: number[] = [];
  const minE = halfKmUp(30, pacesForVdot(input.vdot).E.slow);
  const book = hmPrinted(input, plan.weeks.filter((w) => w.index > 0).length);
  for (const w of plan.weeks) {
    const end = addDays(w.start, w.days - 1);
    const mine = book.filter((b) => b.date >= w.start && b.date <= end);
    const at = (date: string) => w.sessions.find((s) => s.date === date);
    const cut = mine.filter((b) => { const s = at(b.date); return !s || planLine(s) !== b.line; });
    count.uncut += mine.length - cut.length;
    if (!cut.length) continue;
    const hard = w.sessions.filter((s) => s.kind === 'quality' || s.kind === 'long');
    const others = hard.filter((s) => !mine.some((b) => b.date === s.date));
    // Before a Sunday race, race week's first 45-min run stands in this week: it is the one E run.
    const oneE = input.runsPerWeek > 4 && weekday(input.raceDate) === 6 && end === addDays(input.raceDate, -7) ? halfKmUp(45, pacesForVdot(input.vdot).E.slow) : minE;
    const need = [...others.map((s) => printedKm(s) * 1000), ...mine.map((b) => b.m)].reduce((a, b) => a + b, 0) + oneE;
    if (plan.peakKm < 48 || (need > w.km * 1000 && w.index < plan.weeks.length)) { count.fallback += cut.length; fallbackWeeks.push(...new Set(cut.map((b) => b.week))); }
    else if (hard.length >= (input.runsPerWeek === 3 ? 2 : 3)) count.dropped += cut.length;
    else problems.push(...cut.map((b) => { const s = at(b.date); return `book week ${b.week} ${b.date}, ${w.km} km\n  book ${b.line}\n  plan ${s ? planLine(s) : 'nothing'}`; }));
  }
  return { problems, count, fallbackWeeks };
};
const hmInput = (currentKmPerWeek: number, runsPerWeek: RunsPerWeek, vdot = 45, weeks = 24, longRunDay: Weekday = 6, raceDate = RACE): PlanInput => ({
  goal: 'HM', today: addDays(raceDate, 1 - 7 * weeks), raceDate, goalTimeS: 2 * 3600, runsPerWeek, longRunDay, currentKmPerWeek, longestRunKm: Math.min(16, currentKmPerWeek / 2), vdot,
});

describe('HM weeks hold the amounts Tables 13.1–13.3 print', () => {
  it.each([3, 4, 5, 6, 7] as const)('%i runs, 80 km, VDOT 45: every printed amount uncut on its day', (runs) => {
    const input = hmInput(80, runs);
    const { problems, count } = hmCheck(input, generatePlan(input));
    expect(problems).toEqual([]);
    expect(count).toEqual({ uncut: runs === 3 ? 12 : 13, fallback: 0, dropped: 0 });
  });

  // 41 km/week, 5 runs, VDOT 50 (peak 49): week 23's T, 90 min E and one 30-min E run are 32.6 km of a 41 km week.
  it.each([['Saturday', '2027-05-01'], ['Sunday', RACE]])('a %s race keeps the printed week 23 when its Q, long run and one 30-min E run fit', (_, raceDate) => {
    const input = hmInput(41, 5, 50, 18, 6, raceDate);
    expect(hmCheck(input, generatePlan(input)).problems).toEqual([]);
  });

  it.runIf(WIDE === 'HM')('wide grid', () => {
    const failing: string[] = [];
    const kinds: Record<string, number> = {};
    const rows: Record<string, string> = {};
    let plans = 0;
    for (const km of [40, 45, 48, 50, 60, 70, 80, 90, 100, 120]) for (const runs of [3, 4, 5, 6, 7] as const) {
      const sum = { uncut: 0, fallback: 0, dropped: 0 };
      const by: Record<string, number> = {};
      let made = 0;
      for (const vdot of [35, 45, 55, 65]) for (const weeks of [18, 20, 24, 26]) for (const day of [0, 2, 4, 5, 6] as const) for (const raceDate of ['2027-05-01', RACE, '2027-05-05']) {
        const input = hmInput(km, runs, vdot, weeks, day, raceDate);
        const { problems, count, fallbackWeeks } = hmCheck(input, generatePlan(input));
        plans++; made++;
        for (const k of ['uncut', 'fallback', 'dropped'] as const) sum[k] += count[k];
        fallbackWeeks.forEach((w) => { by[`wk ${w}`] = (by[`wk ${w}`] ?? 0) + 1; });
        problems.forEach((x) => { const k = `${x.slice(0, 12)}, race ${raceDate}, ${x.split('\n  plan ')[1]?.slice(0, 7)}`; kinds[k] = (kinds[k] ?? 0) + 1; });
        if (problems.length) failing.push(`${JSON.stringify(input)}\n${problems[0]}`);
      }
      rows[`${km} km, ${runs} runs`] = `${made} plans ${JSON.stringify(sum)} fallback in ${JSON.stringify(by)}`;
    }
    console.info(JSON.stringify(rows, null, 1), plans, 'plans, with a problem:', failing.length, JSON.stringify(kinds));
    expect(failing.slice(0, 5)).toEqual([]);
  }, TIMEOUT_MS);
});

// ---- validatePlan must see each rule: a valid plan of each kind, broken by hand. ----
const KINDS = ['HM', 'HM under 48 km', '2Q', 'cycle4', 'cycle5', 'final12', 'final18', 'final18Time', 'basic'] as const;
type PlanKind = (typeof KINDS)[number];
const FM_KM = { '2Q': 77, cycle4: 100, cycle5: 80, final12: 100, final18: 130, final18Time: 130, basic: 45 } as const;
const fixture = (kind: PlanKind): PlanInput =>
  kind === 'HM' ? hmInput(80, 5) : kind === 'HM under 48 km' ? hmInput(35, 5, 45, 14)
    : { ...fmInput('2Q', FM_KM[kind], 45, 6), fmPlan: kind, today: addDays(RACE, -7 * 18) };

const isLong = (s: Session) => s.kind === 'long';
const isQuality = (s: Session) => s.kind === 'quality';
const isEasy = (s: Session) => s.kind === 'easy';
/** Full weeks before race week, first to last. */
const fullWeeks = (p: Plan) => p.weeks.filter((w) => w.days === 7 && w.index > 0 && w.index < p.weeks.length);
const must = <T>(x: T | undefined): T => { if (x === undefined) throw new Error('nothing to break'); return x; };
const tKm = (km: number): Step[] => [{ zone: 'E', distanceM: 2000 }, { zone: 'T', distanceM: km * 1000 }];
const free = (p: Plan, date: string) => p.weeks.forEach((w) => { w.sessions = w.sessions.filter((s) => s.date !== date); });
const longWeek = (p: Plan, test: (w: Week) => boolean = () => true) => must(fullWeeks(p).slice(1, -1).find((w) => w.sessions.some(isLong) && test(w)));

const BREAK: Record<ViolationRule, (p: Plan) => void> = {
  oneSessionPerDay: (p) => { const w = must(fullWeeks(p)[1]); w.sessions.push(structuredClone(must(w.sessions[0]))); },
  qualityLimit: (p) => { must(fullWeeks(p).find((w) => w.phase !== 'I' && w.sessions.some(isQuality))?.sessions.find(isQuality)).steps = tKm(12); },
  qualityPerWeek: (p) => { const w = must(fullWeeks(p).find((x) => x.phase !== 'I' && x.sessions.some(isQuality) && x.sessions.length > 3)); w.sessions.forEach((s) => { Object.assign(s, { kind: 'quality', steps: tKm(3) }); }); },
  longRunCap: (p) => { must(longWeek(p).sessions.find(isLong)).steps = [{ zone: 'E', distanceM: 45_000 }]; },
  qSpacing: (p) => { const w = longWeek(p); const next = addDays(must(w.sessions.find(isLong)).date, 1); free(p, next); w.sessions.push({ date: next, kind: 'quality', steps: tKm(3) }); },
  noRIBeforeLong: (p) => { const w = longWeek(p); const day = addDays(must(w.sessions.find(isLong)).date, -1); free(p, day); w.sessions.push({ date: day, kind: 'quality', steps: [{ zone: 'R', distanceM: 400, repeat: 5, recoveryM: 400 }] }); },
  q2Spacing: (p) => {
    const w = longWeek(p);
    const day = must(w.sessions.find(isLong)).date;
    w.sessions = w.sessions.filter(isLong);
    for (const d of [1, 6]) { free(p, addDays(day, d)); w.sessions.push({ date: addDays(day, d), kind: 'quality', steps: tKm(3) }); }
    // the long runs after it, so that neither Q is 2–3 days from one
    p.weeks.forEach((x) => { x.sessions = x.sessions.filter((s) => !isLong(s) || s.date === day); });
  },
  easyLongerThanLong: (p) => { const w = longWeek(p, (x) => x.sessions.some((s) => s.kind === 'easy')); must(w.sessions.find((s) => s.kind === 'easy')).steps = [{ zone: 'E', distanceM: sessionKm(must(w.sessions.find(isLong))) * 1000 + 500 }]; },
  weekOverKm: (p) => { const w = must(fullWeeks(p).find((x) => x.sessions.some(isEasy))); must(w.sessions.find(isEasy)).steps = [{ zone: 'E', distanceM: w.km * 1000 }]; },
  easyTooShort: (p) => { must(fullWeeks(p).flatMap((w) => w.sessions).find(isEasy)).steps = [{ zone: 'E', distanceM: 2000 }]; },
  repTooLong: (p) => { must(fullWeeks(p).find((w) => w.phase !== 'I' && w.sessions.some(isQuality))?.sessions.find(isQuality)).steps = [{ zone: 'I', distanceM: 1200, repeat: 2, recoveryM: 400 }]; },
  outsideWeek: (p) => { const w = must(fullWeeks(p)[1]); must(w.sessions[0]).date = addDays(w.start, -1); },
  sessionsOverWeek: (p) => { const w = must(fullWeeks(p).filter((x) => x.sessions.some(isQuality)).at(-1)); must(w.sessions.find(isQuality)).steps.push({ zone: 'E', distanceM: w.km * 1000 }); },
};
/** Rules a kind does not have on purpose (spec 7.3 and the comments of validate.ts). */
const NOT_FOR: Record<PlanKind, ViolationRule[]> = {
  HM: ['qSpacing', 'noRIBeforeLong', 'q2Spacing'],
  'HM under 48 km': ['qSpacing', 'noRIBeforeLong', 'q2Spacing', 'sessionsOverWeek'],
  '2Q': ['qualityLimit', 'repTooLong'], cycle4: ['qualityLimit', 'repTooLong'], final12: ['qualityLimit', 'repTooLong'], final18: ['qualityLimit', 'repTooLong'],
  cycle5: ['qSpacing'],
  final18Time: ['sessionsOverWeek', 'weekOverKm', 'repTooLong'],
  basic: ['sessionsOverWeek', 'weekOverKm', 'repTooLong'],
};
const rulesOf = (kind: PlanKind, change: (p: Plan) => void): string[] => {
  const input = fixture(kind);
  const plan = structuredClone(generatePlan(input));
  expect(validatePlan(plan, input)).toEqual([]);
  change(plan);
  return [...new Set(validatePlan(plan, input).map((v: Violation) => v.rule))];
};

describe('validatePlan sees a plan broken by hand', () => {
  it.each(KINDS.flatMap((kind) => (Object.keys(BREAK) as ViolationRule[]).filter((r) => !NOT_FOR[kind].includes(r)).map((rule) => [kind, rule] as const)))('%s: %s', (kind, rule) => {
    expect(rulesOf(kind, BREAK[rule])).toContain(rule);
  });
});
