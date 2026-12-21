import { describe, expect, it } from 'vitest';
import {
  addDays, daysBetween, generatePlan, HM_RUNS, sessionKm, validatePlan, weekday,
  type FmPlanId, type Plan, type PlanInput, type Session, type Weekday,
} from '../../src/index';

/** The first days of a plan and the race week of runners with few runs (spec 7.3, "Week structure"; owner 2026-12-21). */
const RACE = '2027-05-30'; // a Sunday
const DAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const base: PlanInput = { goal: 'FM', today: RACE, raceDate: RACE, goalTimeS: 12600, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 70, longestRunKm: 21, vdot: 48 };
const make = (i: Partial<PlanInput>, days: number) => {
  const input: PlanInput = { ...base, ...i };
  input.today = addDays(input.raceDate, -days);
  const plan = generatePlan(input);
  expect(validatePlan(plan, input).filter((v) => v.rule !== 'sessionsOverWeek')).toEqual([]);
  return { input, plan };
};
const isHard = (s: Session) => s.kind === 'quality' || s.kind === 'long';
const kindOn = (p: Plan, date: string) => p.weeks.flatMap((w) => w.sessions).find((s) => s.date === date);

const PLANS: [string, Partial<PlanInput>][] = [
  ['HM', { goal: 'HM', goalTimeS: 6000 }],
  ...(['basic', '2Q', 'cycle4', 'cycle5', 'final12'] as FmPlanId[]).map((fmPlan): [string, Partial<PlanInput>] => [fmPlan, { fmPlan }]),
  ...(['final18', 'final18Time'] as FmPlanId[]).map((fmPlan): [string, Partial<PlanInput>] => [fmPlan, { fmPlan, currentKmPerWeek: 130, longestRunKm: 30 }]),
];

describe('the day the plan is made (question 5)', () => {
  it.each(PLANS)('%s: never a long or quality session, for any length and long-run day', (_, i) => {
    for (const longRunDay of DAYS) for (let days = 84; days <= 119; days++) {
      const { input, plan } = make({ ...i, longRunDay }, days);
      expect(plan.weeks.flatMap((w) => w.sessions).filter((s) => isHard(s) && s.date === input.today), `${days} days, long run ${longRunDay}`).toEqual([]);
    }
  });

  it('becomes an E run of the size of the week\'s other E runs', () => {
    for (const [i, days] of [[{ fmPlan: '2Q' }, 126], [{ goal: 'HM', goalTimeS: 6000, raceDate: '2027-05-29' }, 90]] as [Partial<PlanInput>, number][]) {
      const { input, plan } = make(i, days);
      const first = kindOn(plan, input.today);
      const easy = plan.weeks[0]?.sessions.filter((s) => s.kind === 'easy') ?? [];
      expect(first?.kind).toBe('easy');
      expect(easy.length).toBeGreaterThan(1);
      expect(new Set(easy.map(sessionKm)).size).toBe(1);
    }
  });

  it('is a rest day when the week has no run left for it', () => {
    // 3 runs, 5-week cycle, first week of 5 days from its Sunday: T and R stay, 3 × 5 / 7 = 2 runs.
    const { input, plan } = make({ fmPlan: 'cycle5', runsPerWeek: 3, raceDate: '2027-05-28', longRunDay: 6 }, 89);
    expect(weekday(input.today)).toBe(6);
    expect(plan.weeks[0]).toMatchObject({ index: 1, days: 5 });
    expect(plan.weeks[0]?.sessions.map((s) => [daysBetween(input.today, s.date), s.kind])).toEqual([[3, 'quality'], [4, 'quality']]);
  });
});

describe('a first week of 4–6 days (question 6)', () => {
  it.each(PLANS.filter(([id]) => id !== 'basic'))('%s: runs × days / 7, never fewer than its Q sessions', (_, i) => {
    let fewer = 0;
    for (const runsPerWeek of [3, 4, 5, 6] as const) for (const longRunDay of DAYS) for (let days = 84; days < 91; days++) {
      const { plan } = make({ ...i, runsPerWeek, longRunDay }, days);
      const week = plan.weeks[0];
      if (!week || week.index !== 1 || week.days === 7) continue;
      const scaled = Math.round((runsPerWeek * week.days) / 7);
      expect(week.sessions.length, `${runsPerWeek} runs, long run ${longRunDay}, ${days} days`).toBeLessThanOrEqual(Math.max(scaled, week.sessions.filter(isHard).length));
      if (week.sessions.length === scaled) fewer++;
    }
    expect(fewer).toBeGreaterThan(40);
  });
});

describe('HM race week with 3–4 runs (question 19)', () => {
  const lastDays = (p: Plan) => p.weeks.flatMap((w) => w.sessions).map((s) => daysBetween(s.date, p.raceDate)).filter((d) => d <= 9);
  it.each(DAYS)('race weekday %i: no two runs on consecutive days from the day before the 90 min E to the race', (r) => {
    for (const runsPerWeek of [3, 4] as const) for (const longRunDay of DAYS) for (const currentKmPerWeek of [25, 45, 70]) {
      const { plan } = make({ goal: 'HM', goalTimeS: 6000, raceDate: addDays('2027-05-24', r), longRunDay, runsPerWeek, currentKmPerWeek, longestRunKm: 10 }, 126);
      const sunday = r === 6;
      expect(lastDays(plan).filter((d) => d <= (sunday ? 8 : 7)), `${runsPerWeek} runs, long run ${longRunDay}, ${currentKmPerWeek} km`)
        .toEqual(sunday ? (runsPerWeek === 3 ? [8, 5, 3, 0] : [8, 5, 3, 1, 0]) : [7, 4, 2, 0]);
      expect(lastDays(plan)).not.toContain(sunday ? 9 : 8);
    }
  });

  it('4 runs: the E days of the week before keep clear of the last run of the week before that', () => {
    for (const r of DAYS.slice(0, 6)) for (const longRunDay of DAYS) {
      const { plan } = make({ goal: 'HM', goalTimeS: 6000, raceDate: addDays('2027-05-24', r), longRunDay, runsPerWeek: 4, longestRunKm: 10 }, 126);
      const all = plan.weeks.flatMap((w) => w.sessions).map((s) => daysBetween(s.date, plan.raceDate));
      expect(all, `race ${r}, long run ${longRunDay}`).toContain(14);
      expect(all.filter((d) => d < 14), `race ${r}, long run ${longRunDay}`).toEqual([12, 10, 9, 7, 4, 2, 0]);
    }
  });

  it('5 runs and more keep every day in the book\'s order', () => {
    const { plan } = make({ goal: 'HM', goalTimeS: 6000, runsPerWeek: 5 }, 126);
    expect(lastDays(plan).filter((d) => d < 9)).toEqual([8, 7, 6, 5, 4, 2, 0]);
    expect(HM_RUNS.raceWeekEasyOrder).toEqual([6, 5, 3, 1, 2]);
  });
});
