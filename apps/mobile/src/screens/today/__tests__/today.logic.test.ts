import { addDays, generatePlan, type PlanInput } from '@paceplan/core';

import { todayView } from '../today.logic';

const input: PlanInput = {
  goal: 'HM', today: '2026-12-16', raceDate: '2027-04-21', goalTimeS: 6300, runsPerWeek: 4, longRunDay: 6, currentKmPerWeek: 40, longestRunKm: 15,
  canRun5k: true, vdot: 50,
};
const plan = generatePlan(input);

describe('todayView', () => {
  it('no plan', () => {
    expect(todayView(null, '2026-12-16')).toEqual({ kind: 'noPlan' });
  });

  it('a day with a session gives it and its week', () => {
    for (const week of plan.weeks) for (const session of week.sessions) expect(todayView(plan, session.date)).toEqual({ kind: 'session', session, week });
  });

  it('a rest day gives the next session and the week of that session, also across weeks', () => {
    const weeks = plan.weeks.filter((w) => w.sessions.length);
    const all = weeks.flatMap((week) => week.sessions.map((session) => ({ session, week })));
    let rests = 0;
    all.slice(1).forEach(({ session, week }, i) => {
      const day = addDays(all[i].session.date, 1);
      if (day === session.date) return;
      rests += 1;
      expect(todayView(plan, day)).toEqual({ kind: 'rest', next: session, week });
    });
    expect(rests).toBeGreaterThan(0);
  });

  it('race day is a session, the day after the plan is finished', () => {
    expect(todayView(plan, input.raceDate)).toMatchObject({ kind: 'session', session: { kind: 'race' } });
    expect(todayView(plan, addDays(input.raceDate, 1))).toEqual({ kind: 'finished' });
  });
});
