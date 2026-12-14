import { generatePlan, type PlanInput } from '@paceplan/core';

import { fromPlanRows, toPlanRows } from '../planRows.logic';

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
  canRun5k: true,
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
