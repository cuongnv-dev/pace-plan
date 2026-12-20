import { generatePlan, pacesForVdot, type PlanInput, type Week } from '@paceplan/core';

import { sessionPaces } from '../sessionPaces.logic';
import { planData } from '../testData';

const input: PlanInput = {
  goal: 'HM', today: '2026-12-16', raceDate: '2027-04-21', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22,
  vdot: 50, consistentWeeks: '6+',
};
const plan = generatePlan(input);
const week = (vdot?: number): Week => ({ ...plan.weeks[0], vdot });
const entry = (id: number, vdot: number, appliedOn: string) => ({ id, vdot, appliedOn, result: null });
// Newest first: 50 applied 01/11, then 52 on 17/12.
const data = planData({
  vdot: 52,
  vdotHistory: [entry(2, 52, '2026-12-17'), entry(1, 50, '2026-11-01')],
  active: { id: 1, input, plan, sessionIds: {} },
});

describe('sessionPaces', () => {
  it('a week training 2 below the VDOT moves with it from the day it is applied (Review Focus 1)', () => {
    const w = week(48);
    expect(sessionPaces(data, w, '2026-12-16')).toEqual(pacesForVdot(48));
    expect(sessionPaces(data, w, '2026-12-17')).toEqual(pacesForVdot(50));
    expect(sessionPaces(data, w, '2027-01-20')).toEqual(pacesForVdot(50));
  });

  it('a week without its own VDOT takes the VDOT in force', () => {
    expect(sessionPaces(data, week(), '2026-12-16')).toEqual(pacesForVdot(50));
    expect(sessionPaces(data, week(), '2026-12-17')).toEqual(pacesForVdot(52));
  });

  it('a date before every entry uses the oldest one', () => {
    expect(sessionPaces(data, week(), '2026-10-01')).toEqual(pacesForVdot(50));
  });

  it('with no history, the plan was made at input.vdot', () => {
    expect(sessionPaces({ ...data, vdotHistory: [] }, week(48), '2026-12-17')).toEqual(pacesForVdot(48));
  });

  it('is null without an active plan', () => {
    expect(sessionPaces(planData(), week(), '2026-12-17')).toBeNull();
  });
});
