import { describe, expect, it } from 'vitest';
import { addDays, generatePlan, mondayWeeks, weekday, type FmPlanId, type PlanInput } from '../../src/index';

const base: PlanInput = {
  goal: 'FM', today: '2026-12-16', raceDate: '2027-04-18', goalTimeS: 14400, runsPerWeek: 5, longRunDay: 6,
  currentKmPerWeek: 60, longestRunKm: 22, longestRunMin: 125, vdot: 50, fastWorkouts6w: true, consistentWeeks: '6+', fmPlan: '2Q',
};
const hm: PlanInput = { ...base, goal: 'HM', goalTimeS: 6300, fmPlan: undefined };
// A race on every weekday, for each goal.
const races = Array.from({ length: 7 }, (_, i) => addDays('2027-04-12', i));

describe('mondayWeeks', () => {
  it.each(races.flatMap((raceDate) => [[`HM ${raceDate}`, { ...hm, raceDate }], [`FM ${raceDate}`, { ...base, raceDate }]] as [string, PlanInput][]))(
    '%s: Mondays in a row from the week of today to race week, every session once',
    (_, input) => {
      const plan = generatePlan(input);
      const weeks = mondayWeeks(plan);
      weeks.forEach((w, i) => expect([w.index, weekday(w.start), w.start]).toEqual([i + 1, 0, addDays('2026-12-14', 7 * i)]));
      expect(weeks.flatMap((w) => w.sessions)).toEqual(plan.weeks.flatMap((w) => w.sessions));
      expect(weeks.at(-1)?.sessions.at(-1)).toMatchObject({ date: input.raceDate, kind: 'race' });
      for (const w of weeks) for (const s of w.sessions) expect(s.date >= w.start && s.date <= addDays(w.start, 6)).toBe(true);
    },
  );

  it('one tag per week: a recovery week is tagged once, and race week is a taper', () => {
    for (const raceDate of races) {
      const plan = generatePlan({ ...base, fmPlan: 'cycle4' as FmPlanId, raceDate: addDays(raceDate, 49) });
      const weeks = mondayWeeks(plan);
      expect(weeks.at(-1)?.tag).toBe('taper');
      const recovery = plan.weeks.filter((w) => w.recovery && !w.taper).length;
      expect(recovery).toBeGreaterThan(0);
      expect(weeks.filter((w) => w.tag === 'recovery')).toHaveLength(recovery);
    }
  });
});
