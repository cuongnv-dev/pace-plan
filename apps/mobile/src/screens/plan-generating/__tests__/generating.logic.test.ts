import type { PlanInput } from '@paceplan/core';

import { checkPlan, startGenerating } from '../generating.logic';

const hm: PlanInput = {
  goal: 'HM', today: '2026-12-16', raceDate: '2027-04-21', goalTimeS: 6300, runsPerWeek: 4, longRunDay: 6,
  currentKmPerWeek: 40, longestRunKm: 15, canRun5k: true, vdot: 50,
};
const fm: PlanInput = {
  ...hm, goal: 'FM', goalTimeS: 13500, runsPerWeek: 6, currentKmPerWeek: 80, longestRunKm: 30, longestRunMin: 150,
  fastWorkouts6w: true, consistentWeeks: '6+', fmPlan: '2Q',
};

describe('checkPlan', () => {
  it('builds the plan and judges the goal on the weeks after week 0', () => {
    const { plan, goal, minimums } = checkPlan({ ...hm, goalTimeS: 4800 });
    expect(plan.weeks.length).toBeGreaterThan(12);
    expect(goal).toMatchObject({ label: 'unrealistic', suggestedTimeS: expect.any(Number) });
    expect(minimums.warn).toContain('hmFewRuns');
  });
});

describe('startGenerating', () => {
  it('on the same day keeps the input and checks the plan', () => {
    const s = startGenerating(hm, hm.today);
    expect(s).toEqual({ input: hm, checked: checkPlan(hm) });
  });

  it('a day later uses the new day', () => {
    const s = startGenerating(hm, '2026-12-17');
    expect(s).toMatchObject({ input: { today: '2026-12-17' } });
    expect('checked' in s && s.checked).toEqual(checkPlan({ ...hm, today: '2026-12-17' }));
  });

  it('without an input, or when the race date is now too close, goes back to the start', () => {
    expect(startGenerating(undefined, '2026-12-16')).toEqual({ backTo: '/create-plan' });
    expect(startGenerating(hm, '2027-04-01')).toEqual({ backTo: '/create-plan' });
  });

  it('an FM plan still offered the next day goes on', () => {
    expect(startGenerating(fm, '2026-12-17')).toMatchObject({ input: { fmPlan: '2Q' }, checked: { plan: { fmPlan: '2Q' } } });
  });

  it('an FM plan not offered on the new day goes back to the plan choice, without it', () => {
    const chosen = { ...fm, fmPlan: 'final18' as const }; // needs 125 km a week, this runner has 80
    const s = startGenerating(chosen, '2026-12-17');
    expect(s).toMatchObject({ backTo: '/create-plan/plans', input: { today: '2026-12-17' } });
    expect('input' in s && s.input).not.toHaveProperty('fmPlan');
    expect(chosen.fmPlan).toBe('final18'); // the draft's own input is not changed
  });

  it('on the same day the choice is not questioned again', () => {
    expect(startGenerating({ ...fm, fmPlan: 'basic' }, fm.today)).toMatchObject({ checked: { plan: { fmPlan: 'basic' } } });
  });
});
