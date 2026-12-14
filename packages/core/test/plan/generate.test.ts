import { describe, expect, it } from 'vitest';
import { addDays, generatePlan, minEasyRunKm, pacesForVdot, planCalendar, sessionKm, validatePlan, validatePlanInput, VDOT_LIMITS, weekday, type Plan, type PlanInput, type Weekday } from '../../src/index';

const base: PlanInput = {
  goal: 'HM',
  today: '2026-12-14',
  raceDate: '2027-03-14', // 90 days: the shortest plan is 12 weeks (84 days)
  goalTimeS: 6300,
  runsPerWeek: 4,
  longRunDay: 6,
  currentKmPerWeek: 30,
  longestRunKm: 10,
  canRun5k: true,
  vdot: 45,
};

/** Race on the Sunday that ends week N of a plan starting `today`. */
const sundayOfWeek = (today: string, n: number) => {
  const leftover = weekday(today) === 0 ? 0 : 7 - weekday(today);
  const partial = leftover >= 4;
  return addDays(today, leftover - 1 + 7 * (partial ? n - 1 : n));
};

/** Race-week E size: floor(taper % × peak) / runs, rounded down to 0.5 km, at least the 30-min E minimum. */
const raceWeekEasyKm = (input: PlanInput, peakKm: number) =>
  Math.max(
    minEasyRunKm(pacesForVdot(input.vdot).E.slow),
    Math.floor((Math.floor((input.goal === 'HM' ? 0.6 : 0.5) * peakKm) / input.runsPerWeek) * 2) / 2,
  );

/** The grids generate thousands of plans: seconds on a CI runner, over Vitest's 5 s default. */
const GRID_TIMEOUT_MS = 30_000;

/** E runs in the 7 days before the race above race-week size. */
const bigEasyBeforeRace = (plan: Plan, input: PlanInput) =>
  plan.weeks
    .flatMap((w) => w.sessions)
    .filter((x) => x.kind === 'easy' && x.date >= addDays(input.raceDate, -6) && sessionKm(x) > raceWeekEasyKm(input, plan.peakKm));

describe('generatePlan', () => {
  it('throws on an input validatePlanInput rejects', () => {
    expect(() => generatePlan({ ...base, canRun5k: false })).toThrow(/cannotRun5k/);
  });

  it('gives a valid plan for every grid case', () => {
    const starts = ['2026-12-14', '2026-12-17', '2026-12-18']; // Mon, Thu, Fri
    let checked = 0;
    for (const goal of ['HM', 'FM'] as const)
      for (const runsPerWeek of [3, 4, 5, 6] as const)
        for (const n of [12, 16, 20, 26])
          for (const currentKmPerWeek of [10, 30, 60, 90])
            for (const longRunDay of [5, 6] as Weekday[])
              for (const today of starts)
                // The lowest VDOT the app accepts (spec 7.2), and a fast runner.
                for (const vdot of [VDOT_LIMITS.min, 70]) {
                  const input: PlanInput = {
                    ...base,
                    goal,
                    today,
                    raceDate: sundayOfWeek(today, n),
                    runsPerWeek,
                    longRunDay,
                    currentKmPerWeek,
                    longestRunKm: Math.max(5, Math.round(currentKmPerWeek * 0.3)),
                    vdot,
                  };
                  if (validatePlanInput(input).length) continue; // outside 84–182 days
                  expect(planCalendar(today, input.raceDate).weeks).toHaveLength(n);
                  const label = `${goal} runs=${runsPerWeek} N=${n} km=${currentKmPerWeek} long=${longRunDay} today=${today} vdot=${vdot}`;
                  const plan = generatePlan(input);
                  expect(validatePlan(plan, input), label).toEqual([]);
                  const sessions = plan.weeks.flatMap((w) => w.sessions);
                  for (const s of sessions) expect(sessionKm(s), `${label} ${s.date}`).toBeGreaterThan(0);
                  expect(sessions.filter((s) => s.kind === 'test'), label).toEqual([]);
                  const minE = minEasyRunKm(pacesForVdot(vdot).E.slow);
                  for (const s of sessions.filter((x) => x.kind === 'easy')) {
                    expect(sessionKm(s), `${label} ${s.date} E ≥ 30 min`).toBeGreaterThanOrEqual(minE - 1e-6);
                    // E runs carry no warm-up or cool-down (owner 2026-12-14): one E step, then strides at most.
                    expect(s.steps.map((st) => st.zone).join(), `${label} ${s.date}`).toMatch(/^E(,R)?$/);
                  }
                  for (const s of sessions.filter((x) => x.kind === 'long' && x.steps.every((st) => st.zone === 'E'))) {
                    expect(s.steps, `${label} ${s.date} plain long run`).toHaveLength(1);
                  }
                  for (const w of plan.weeks) expect(w, label).not.toHaveProperty('test');
                  expect(sessions.at(-1), label).toMatchObject({ date: input.raceDate, kind: 'race' });
                  expect(bigEasyBeforeRace(plan, input), label).toEqual([]);
                  for (const w of plan.weeks) {
                    const long = w.sessions.find((x) => x.kind === 'long');
                    for (const e of w.sessions.filter((x) => x.kind === 'easy' && long)) {
                      expect(sessionKm(e), `${label} ${e.date} E vs long`).toBeLessThanOrEqual(sessionKm(long ?? e));
                    }
                  }
                  plan.weeks.forEach((w, i) => {
                    const prev = plan.weeks[i - 1];
                    if (prev) {
                      expect(w.index, label).toBe(prev.index + 1);
                      expect(w.start, label).toBe(addDays(prev.start, prev.days));
                    }
                  });
                  checked++;
                }
    // 1536 cases minus 384 the 84–182-day rule rejects: Mon N = 12 (83 days), Thu N = 12 (80), Fri N = 26 (184).
    expect(checked).toBe(1152);
  }, GRID_TIMEOUT_MS);

  it('builds the HM 13-week spot case (Mon 2026-12-14, 4 runs, Sunday long run, 30 km)', () => {
    const plan = generatePlan(base);
    expect(plan.weeks).toHaveLength(13);
    const week1 = plan.weeks[0];
    expect(week1?.sessions.filter((s) => s.kind === 'quality')).toHaveLength(0);
    expect(week1?.sessions).toHaveLength(4);
    expect(plan.weeks.at(-1)?.km).toBe(Math.floor(0.6 * plan.peakKm));
  });

  it('replaces Q below the floor with E + strides (HM, 20 km/week, 3 runs)', () => {
    // 20 km: T 10% = 2 km < 3 km floor. (At 10 km no E run reaches the 30-min minimum, so the week has no room.)
    const plan = generatePlan({ ...base, currentKmPerWeek: 20, longestRunKm: 8, runsPerWeek: 3 });
    const sessions = plan.weeks.flatMap((w) => w.sessions);
    expect(sessions.filter((s) => s.kind === 'quality')).toHaveLength(0);
    expect(sessions.some((s) => s.kind === 'easy' && s.steps.some((st) => st.durationS))).toBe(true);
  });

  it('keeps a valid plan for a race that is not on a Sunday (race Wednesday)', () => {
    const input = { ...base, raceDate: '2027-03-17' };
    const plan = generatePlan(input);
    expect(validatePlan(plan, input)).toEqual([]);
    expect(plan.weeks.at(-1)?.days).toBe(3);
  });

  it('caps E runs at the long run; the excess is not run (FM, 45 km, 3 runs; owner 2026-12-11)', () => {
    const plan = generatePlan({ ...base, goal: 'FM', raceDate: '2027-04-04', currentKmPerWeek: 45, longestRunKm: 15, runsPerWeek: 3 });
    const week5 = plan.weeks.find((w) => w.index === 5);
    const long = week5?.sessions.find((s) => s.kind === 'long');
    expect(long && sessionKm(long)).toBe(13.5);
    for (const s of week5?.sessions.filter((x) => x.kind === 'easy') ?? []) expect(sessionKm(s)).toBeLessThanOrEqual(13.5);
    expect(week5?.km).toBe(45);
    expect((week5?.sessions ?? []).reduce((sum, s) => sum + sessionKm(s), 0)).toBeLessThan(45);
  });

  it('treats the last 7 days as race week for a race Monday–Saturday (owner 2026-12-11)', () => {
    // Problems are collected and asserted once: one expect per session made this grid too slow for CI.
    const problems: string[] = [];
    let checked = 0;
    for (const goal of ['HM', 'FM'] as const)
      for (const runsPerWeek of [3, 4, 5, 6] as const)
        for (const currentKmPerWeek of [10, 30, 70, 90])
          for (const longestRunKm of [5, Math.max(5, Math.round(currentKmPerWeek * 0.3))])
            for (const longRunDay of [0, 1, 2, 3, 4, 5, 6] as Weekday[])
              for (const n of [13, 17, 21, 26])
                for (let offset = 0; offset < 6; offset++) {
                  // Race Monday…Saturday of week N from Monday 2026-12-14.
                  const raceDate = addDays('2026-12-14', 7 * (n - 1) + offset);
                  const input: PlanInput = { ...base, goal, runsPerWeek, currentKmPerWeek, longestRunKm, longRunDay, raceDate };
                  const label = `${goal} runs=${runsPerWeek} km=${currentKmPerWeek} longest=${longestRunKm} long=${longRunDay} race=${raceDate}`;
                  const plan = generatePlan(input);
                  const violations = validatePlan(plan, input);
                  if (violations.length) problems.push(`${label}: ${JSON.stringify(violations)}`);
                  const window = plan.weeks.flatMap((w) => w.sessions).filter((x) => x.date >= addDays(raceDate, -6) && x.date < raceDate);
                  if (window.some((x) => x.kind === 'long')) problems.push(`${label}: long run in the race window`);
                  if (window.some((x) => x.kind === 'quality' && x.date !== addDays(raceDate, -4))) problems.push(`${label}: Q in the race window`);
                  if (bigEasyBeforeRace(plan, input).length) problems.push(`${label}: E above race-week size`);
                  for (const w of plan.weeks) {
                    const long = w.sessions.find((x) => x.kind === 'long');
                    if (long && w.sessions.some((x) => x.kind === 'easy' && sessionKm(x) > sessionKm(long))) problems.push(`${label} week ${w.index}: E longer than the long run`);
                  }
                  checked++;
                }
    expect(problems).toEqual([]);
    expect(checked).toBe(2 * 4 * 4 * 2 * 7 * 4 * 6);
  }, GRID_TIMEOUT_MS);

  it('keeps the review cases valid (recovery week N−1, easy share after the window, E vs long run)', () => {
    const cases: Partial<PlanInput>[] = [
      { runsPerWeek: 6, currentKmPerWeek: 70, longRunDay: 0, raceDate: '2027-04-06', longestRunKm: 15 },
      { runsPerWeek: 4, currentKmPerWeek: 70, longRunDay: 5, raceDate: '2027-03-17', longestRunKm: 5 },
      { goal: 'FM', runsPerWeek: 5, currentKmPerWeek: 70, longRunDay: 3, raceDate: '2027-03-08', longestRunKm: 5 }, // a Monday race, 84 days
    ];
    for (const c of cases) {
      const input = { ...base, ...c };
      const plan = generatePlan(input);
      expect(validatePlan(plan, input), JSON.stringify(c)).toEqual([]);
      for (const w of plan.weeks) {
        const long = w.sessions.find((x) => x.kind === 'long');
        for (const e of w.sessions.filter((x) => x.kind === 'easy' && long)) expect(sessionKm(e)).toBeLessThanOrEqual(sessionKm(long ?? e));
      }
    }
  });

  it('moves weeks into Phase I on a low base: current km < 50% of the runs/week cap (owner 2026-12-12)', () => {
    const phaseI = (currentKmPerWeek: number) =>
      generatePlan({ ...base, goal: 'FM', currentKmPerWeek, longestRunKm: 5 }).weeks.filter((w) => w.phase === 'I').length;
    // FM, N = 13, 4 runs: cap 65 km, so below 32.5 km Phase I grows from 4 to 6 weeks. (HM N ≥ 13 already has
    // 4 Phase I weeks, its low-base minimum; the HM path is rebuilt from chapter 13 in Task 5.)
    expect(phaseI(32)).toBe(6);
    expect(phaseI(33)).toBe(4);
  });
});
