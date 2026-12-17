import { generatePlan, type PlanInput } from '@paceplan/core';

import i18n from '@/i18n';

import { goalView, personalLines } from '../profile.logic';

const t = i18n.t.bind(i18n);
const none = { displayName: null, birthYear: null, sex: null, weightKg: null, heightCm: null };
const hm: PlanInput = {
  goal: 'HM', today: '2026-12-16', raceDate: '2027-04-24', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22,
  vdot: 50, consistentWeeks: '6+',
};
const fm: PlanInput = { ...hm, goal: 'FM', raceDate: '2027-04-20', goalTimeS: 14400, runsPerWeek: 4, fastWorkouts6w: true, fmPlan: '2Q' };

describe('personalLines', () => {
  it('who on the first line, the body on the second; empty fields are left out', () => {
    expect(personalLines({ displayName: 'Minh', birthYear: 1990, sex: 'male', weightKg: 65, heightCm: 172 }, t)).toEqual(['Minh · Nam · 1990', '65 kg · 172 cm']);
    expect(personalLines({ ...none, sex: 'female', heightCm: 160 }, t)).toEqual(['Nữ', '160 cm']);
    expect(personalLines({ ...none, weightKg: 62.5 }, t)).toEqual(['62,5 kg']);
  });

  it('no line with nothing saved', () => {
    expect(personalLines(none, t)).toEqual([]);
    expect(personalLines(null, t)).toEqual([]);
  });
});

describe('goalView', () => {
  it('HM, and FM with its plan name', () => {
    expect(goalView({ input: hm, plan: generatePlan(hm) }, t)).toEqual({ label: 'Half marathon · 24/04/2027 · 1:45:00', detail: '5 buổi mỗi tuần' });
    expect(goalView({ input: fm, plan: generatePlan(fm) }, t)).toEqual({
      label: 'Marathon · Hai buổi chính mỗi tuần · 20/04/2027 · 4:00:00',
      detail: '4 buổi mỗi tuần',
    });
  });

  it('no plan', () => {
    expect(goalView(null, t)).toEqual({ label: 'Chưa có giáo án' });
  });
});
