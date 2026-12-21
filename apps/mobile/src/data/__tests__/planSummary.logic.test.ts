import { generatePlan, mondayWeeks, weekSessionsKm, type PlanInput } from '@paceplan/core';

import i18n from '@/i18n';

import { planSummary } from '../planSummary.logic';

const t = i18n.t.bind(i18n);
const hm: PlanInput = {
  goal: 'HM', today: '2026-12-16', raceDate: '2027-04-24', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22,
  vdot: 50, consistentWeeks: '6+',
};
const fm: PlanInput = { ...hm, goal: 'FM', raceDate: '2027-04-20', goalTimeS: 14400, fastWorkouts6w: true, fmPlan: '2Q' };

describe('planSummary', () => {
  it('HM has no plan name, FM has one', () => {
    expect(planSummary({ input: hm, plan: generatePlan(hm) }, t)).toMatchObject({ name: 'Half marathon', race: 'Ngày đua 24/04/2027 · Mục tiêu 1:45:00' });
    expect(planSummary({ input: fm, plan: generatePlan(fm) }, t)).toMatchObject({
      name: 'Marathon · Hai buổi chính mỗi tuần',
      race: 'Ngày đua 20/04/2027 · Mục tiêu 4:00:00',
    });
  });

  it('counts calendar weeks and takes the highest of them', () => {
    const plan = generatePlan(hm);
    const weeks = mondayWeeks(plan);
    expect(planSummary({ input: hm, plan }, t).volume).toBe(`${weeks.length} tuần lịch · cao nhất ${Math.max(...weeks.map(weekSessionsKm))} km/tuần`);
  });
});
