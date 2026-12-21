import { generatePlan, type PlanInput } from '@paceplan/core';

import { fromPlanRows, pastRaces, toPlanRows } from '../planRows.logic';

// The Plan 2a HM spot input (core generate.test.ts), and an FM that starts on a Saturday, so it has a 2-day week 0.
const hm: PlanInput = {
  goal: 'HM',
  today: '2026-12-14',
  raceDate: '2027-03-14',
  goalTimeS: 6300,
  runsPerWeek: 4,
  longRunDay: 6,
  currentKmPerWeek: 30,
  longestRunKm: 10,
  vdot: 45,
};
const fm: PlanInput = {
  ...hm,
  goal: 'FM',
  today: '2026-12-19',
  raceDate: '2027-04-25',
  goalTimeS: 13500,
  currentKmPerWeek: 45,
  longestRunKm: 18,
  runsPerWeek: 5,
};

const roundTrip = (input: PlanInput) => {
  const plan = generatePlan(input);
  const rows = toPlanRows(plan);
  const db = {
    input,
    weeks: rows.p_weeks,
    peak_km: rows.p_peak_km,
    max_long_run_km: rows.p_max_long_run_km,
  };
  // The DB returns sessions in any order: shuffle them to prove fromPlanRows sorts.
  return { plan, back: fromPlanRows(db, [...rows.p_sessions].reverse()) };
};

describe('plan rows', () => {
  it('an HM plan survives the trip to DB rows and back', () => {
    const { plan, back } = roundTrip(hm);
    expect(back).toEqual(plan);
  });

  it('an FM plan with a week 0 survives the trip too', () => {
    const { plan, back } = roundTrip(fm);
    expect(plan.weeks[0]?.index).toBe(0);
    expect(back).toEqual(plan);
  });

  it('keeps the week VDOT and optional sessions through rows and back (FM 2Q)', () => {
    const { plan, back } = roundTrip(fm);
    const rows = toPlanRows(plan);
    const week1 = rows.p_weeks.find((w) => w.index === 1);
    expect(week1).toMatchObject({ vdot: fm.vdot - 2 });
    const optionalDates = plan.weeks.flatMap((w) => w.sessions.filter((s) => s.optional).map((s) => s.date));
    expect(optionalDates.length).toBeGreaterThan(0);
    expect(back.weeks.flatMap((w) => w.sessions.filter((s) => s.optional).map((s) => s.date))).toEqual(optionalDates);
  });

  it('keeps the walk (W) steps of a Basic plan through rows and back', () => {
    const { plan, back } = roundTrip({ ...fm, fmPlan: 'basic', runsPerWeek: 4 });
    const walkSteps = (p: typeof plan) => p.weeks.flatMap((w) => w.sessions).flatMap((s) => s.steps.filter((st) => st.zone === 'W'));
    expect(walkSteps(plan).length).toBeGreaterThan(0);
    expect(walkSteps(back)).toEqual(walkSteps(plan));
    expect(back).toEqual(plan);
  });

  it('weeks go to the DB without their sessions, and each session carries its week index', () => {
    const rows = toPlanRows(generatePlan(hm));
    expect(rows.p_weeks[0]).not.toHaveProperty('sessions');
    expect(rows.p_weeks[0]).not.toHaveProperty('test'); // no mid-plan test since Plan 2d
    expect(rows.p_sessions[0]).toEqual({
      week_index: 1,
      session_date: expect.any(String),
      kind: expect.any(String),
      steps: expect.any(Array),
    });
  });
});

describe('pastRaces', () => {
  const race = (id: number, session_date: string, today: string) => ({ id, session_date, plans: { today } });

  it('the races run before the next plan was made, that day included, not the one of the newest plan', () => {
    expect(pastRaces([race(1, '2026-10-04', '2026-06-01'), race(2, '2027-01-10', '2026-10-04'), race(3, '2027-05-01', '2027-01-11')])).toEqual({
      '2026-10-04': 1, '2027-01-10': 2,
    });
    expect(pastRaces([race(1, '2026-10-04', '2026-06-01')])).toEqual({});
  });
  it('a plan left before its race has none, also when a third plan is made after that day', () =>
    expect(pastRaces([race(1, '2027-04-10', '2026-12-01'), race(2, '2027-05-15', '2027-02-01'), race(3, '2027-08-01', '2027-04-11')])).toEqual({}));
});
