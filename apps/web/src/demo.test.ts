import { daysBetween, PLAN_WEEKS } from '@paceplan/core';
import { describe, expect, it } from 'vitest';

import { demo, DEMO_WEEKS, raceSunday, type DemoInput } from './demo.logic';
import i18n from './i18n';

const TODAY = '2026-12-22';
const run = (input: Partial<DemoInput> = {}) =>
  demo({ race: '10K', time: '47:54', km: 40, runs: 5, goal: 'HM', weeks: 18, ...input }, new Date(`${TODAY}T09:00:00`), TODAY, i18n.t);

describe('demo', () => {
  it('gives the paces the app shows for this result', () => {
    const d = run();
    if (!d.ok) throw new Error(d.message);
    expect(d.vdot).toBe(42.1);
    expect(d.weeks.at(-1)?.days.at(-1)).toMatchObject({ weekday: 6, title: 'Ngày đua', zone: 'race' });
  });

  it('predicts the race time at the ambitious goal the app allows after the plan (VDOT + N/4)', () => {
    const d = run({ race: 'FM', time: '3:04:28', km: 90, runs: 6, goal: 'FM', weeks: 24 });
    if (!d.ok) throw new Error(d.message);
    expect(d.vdot).toBe(52);
    expect(d.predicted).toBe('2:48:10'); // VDOT 52 + 24/4, rounded up as the app's suggested time is
  });

  it('puts the race on a Sunday inside the plan window, whatever day it is', () => {
    for (let day = 1; day <= 7; day++) for (let w = DEMO_WEEKS.min; w <= DEMO_WEEKS.max; w++) {
      const today = `2026-12-0${day}`;
      const race = raceSunday(today, w);
      expect(new Date(`${race}T00:00:00Z`).getUTCDay()).toBe(0);
      expect(daysBetween(today, race)).toBeGreaterThanOrEqual(PLAN_WEEKS.minDaysOut);
      expect(daysBetween(today, race)).toBeLessThanOrEqual(PLAN_WEEKS.maxDaysOut);
    }
  });

  it('answers every choice of the sentence with a plan or a reason', () => {
    for (const [race, time] of [['5K', '19:30'], ['5K', '31:00'], ['10K', '47:54'], ['HM', '1:45:00'], ['FM', '4:20:00']] as const)
      for (const goal of ['HM', 'FM'] as const) for (const km of [0, 10, 25, 40, 70, 120, 200]) for (const runs of [3, 4, 5, 6]) for (const weeks of [13, 18, 26]) {
        const d = run({ race, time, goal, km, runs, weeks });
        if (d.ok) expect(d.weeks.length).toBeGreaterThan(11);
        else expect(d.message).not.toMatch(/\{\{|errors\./);
      }
  }, 20_000); // 1,680 plans: near the 5 s default when other suites share the CPU

  it('says what is wrong with a time it cannot read', () => {
    expect(run({ time: '47' })).toMatchObject({ ok: false, field: 'time' });
    expect(run({ time: '2:00:00' })).toMatchObject({ ok: false, field: 'time' });
    expect(run({ km: 5 })).toMatchObject({ ok: false, field: 'km' });
    expect(run({ km: Number.NaN })).toMatchObject({ ok: false, field: 'km' });
  });
});
