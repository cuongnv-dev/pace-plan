import { describe, expect, it } from 'vitest';
import { addDays, checkMinimums, hmBlockKm, generatePlan, goalCheck, goalGaps, raceTimeForVdot, type Plan, type PlanInput } from '../../src/index';

const HM = 21097.5;
const input: PlanInput = {
  goal: 'HM',
  today: '2026-12-14',
  raceDate: '2027-03-07',
  goalTimeS: raceTimeForVdot(HM, 45),
  runsPerWeek: 4,
  longRunDay: 6,
  currentKmPerWeek: 30,
  longestRunKm: 10,
  vdot: 45,
};
const withGap = (gap: number, vdot = 45): PlanInput => ({ ...input, vdot, goalTimeS: raceTimeForVdot(HM, vdot + gap) });
const plan = (peakKm: number): Plan => ({ goal: 'FM', raceDate: input.raceDate, weeks: [], peakKm, maxLongRunKm: 0 });

describe('goalGaps', () => {
  it('gives the achievable (N/6) and ambitious (N/4) VDOT gains, × 1.5 below VDOT 40', () => {
    expect(goalGaps(45, 12)).toEqual({ achievable: 2, ambitious: 3 });
    expect(goalGaps(39.5, 12)).toEqual({ achievable: 3, ambitious: 4.5 });
  });
});

describe('goalCheck (N = 12: N/6 = 2, N/4 = 3)', () => {
  it('labels the gap between the goal VDOT and the current VDOT', () => {
    expect(goalCheck(withGap(0), 12)).toEqual({ label: 'conservative' });
    expect(goalCheck(withGap(-1), 12)).toEqual({ label: 'conservative' });
    expect(goalCheck(withGap(2), 12)).toEqual({ label: 'achievable' });
    expect(goalCheck(withGap(2.5), 12)).toEqual({ label: 'ambitious' });
    expect(goalCheck(withGap(3), 12)).toEqual({ label: 'ambitious' });
  });

  it('suggests the time at VDOT_now + N/6 when unrealistic', () => {
    expect(goalCheck(withGap(3.5), 12)).toEqual({ label: 'unrealistic', suggestedTimeS: Math.ceil(raceTimeForVdot(HM, 47)) });
  });

  it('widens both thresholds × 1.5 below VDOT 40 (VDOT 39.5: 3 and 4.5)', () => {
    expect(goalCheck(withGap(2.5, 39.5), 12).label).toBe('achievable');
    expect(goalCheck(withGap(4, 39.5), 12).label).toBe('ambitious');
    expect(goalCheck(withGap(5, 39.5), 12)).toEqual({ label: 'unrealistic', suggestedTimeS: Math.ceil(raceTimeForVdot(HM, 42.5)) });
  });

  it('calls its own suggested time achievable', () => {
    for (const goal of ['HM', 'FM'] as const)
      for (let vdot = 30; vdot <= 60; vdot += 0.5) {
        const i = { ...input, goal, vdot, goalTimeS: raceTimeForVdot(goal === 'HM' ? HM : 42195, vdot + 10) };
        const { suggestedTimeS = 0 } = goalCheck(i, 13);
        expect(Number.isInteger(suggestedTimeS)).toBe(true); // the form takes whole seconds
        expect(goalCheck({ ...i, goalTimeS: suggestedTimeS }, 13).label, `${goal} ${vdot}`).toBe('achievable');
      }
  });

  it('uses the marathon distance for FM', () => {
    expect(goalCheck({ ...input, goal: 'FM', goalTimeS: raceTimeForVdot(42195, 46) }, 12).label).toBe('achievable');
  });
});

describe('checkMinimums', () => {
  it('blocks HM below the km where the week-23 long run (25% of 85% of the peak) still lasts 30 min at E slow', () => {
    expect([30, 50, 70].map(hmBlockKm)).toEqual([19, 26, 36]);
    const hm: PlanInput = { ...input, raceDate: '2027-05-30', runsPerWeek: 5 };
    expect(checkMinimums({ ...hm, vdot: 70, currentKmPerWeek: 35 }, null).block).toEqual(['hmKmTooLow']);
    expect(checkMinimums({ ...hm, vdot: 70, currentKmPerWeek: 36 }, null).block).toEqual([]);
    expect(checkMinimums({ ...hm, vdot: 30, currentKmPerWeek: 18 }, null).block).toEqual(['hmKmTooLow']);
    expect(checkMinimums({ ...hm, vdot: 30, currentKmPerWeek: 19 }, null).block).toEqual([]);
  });

  it('does not block HM for a short longest run: the book has no 110% rule (owner 2026-12-21)', () => {
    const hm: PlanInput = { ...input, raceDate: '2027-05-30', runsPerWeek: 5, vdot: 70, currentKmPerWeek: 40 };
    expect(checkMinimums({ ...hm, longestRunKm: 6.5 }, null).block).toEqual([]);
  });

  it('blocks HM under 10 km/week at any VDOT', () => {
    expect(checkMinimums({ ...input, vdot: 30, currentKmPerWeek: 9, longestRunKm: 5 }, null).block).toEqual(['hmKmTooLow']);
  });

  it('warns HM below 20 km/week or peak < 30', () => {
    // 24 weeks, 5 runs: no hmFewRuns / hmNoPhaseI.
    const hm: PlanInput = { ...input, raceDate: '2027-05-30', runsPerWeek: 5 };
    expect(checkMinimums({ ...hm, currentKmPerWeek: 15 }, null).warn).toEqual(['lowKm']);
    expect(checkMinimums(hm, { ...plan(29), goal: 'HM' }).warn).toEqual(['lowPeak']);
    expect(checkMinimums(hm, { ...plan(30), goal: 'HM' })).toEqual({ block: [], warn: [], fmOverPredicts: false });
  });

  it('warns HM under 5 runs (the book plans 5+), and a short HM plan without a Phase I base', () => {
    const hm24: PlanInput = { ...input, raceDate: '2027-05-30', currentKmPerWeek: 50, runsPerWeek: 5 };
    expect(checkMinimums({ ...hm24, runsPerWeek: 4 }, null).warn).toContain('hmFewRuns');
    expect(checkMinimums({ ...hm24, runsPerWeek: 3 }, null).warn).toContain('hmFewRuns');
    expect(checkMinimums(hm24, null).warn).toEqual([]);
    const hm16: PlanInput = { ...hm24, raceDate: addDays(hm24.today, 7 * 16) };
    expect(checkMinimums({ ...hm16, currentKmPerWeek: 40 }, null).warn).toContain('hmNoPhaseI');
    expect(checkMinimums({ ...hm16, consistentWeeks: '4-5' }, null).warn).not.toContain('hmNoPhaseI');
    expect(checkMinimums({ ...hm16, consistentWeeks: '6+' }, null).warn).not.toContain('hmNoPhaseI');
    expect(checkMinimums({ ...hm16, consistentWeeks: '<4' }, null).warn).toContain('hmNoPhaseI');
    expect(checkMinimums(hm16, null).warn).toContain('hmNoPhaseI'); // a missing answer counts as the least fit
    expect(checkMinimums({ ...hm24, currentKmPerWeek: 40 }, null).warn).not.toContain('hmNoPhaseI');
  });

  it('blocks FM below 20 km/week; no short-plan block (plans are ≥ 12 weeks since Plan 2d)', () => {
    const fm = { ...input, goal: 'FM' as const };
    expect(checkMinimums({ ...fm, currentKmPerWeek: 19 }, null).block).toEqual(['fmKmTooLow']);
    expect(checkMinimums({ ...fm, currentKmPerWeek: 35, raceDate: '2027-03-07' }, null).block).toEqual([]);
    expect(checkMinimums({ ...fm, currentKmPerWeek: 35 }, null).block).toEqual([]);
  });

  it('warns FM with 3 runs/week', () => {
    const result = checkMinimums({ ...input, goal: 'FM', currentKmPerWeek: 50, runsPerWeek: 3 }, plan(60));
    expect(result).toEqual({ block: [], warn: ['threeRuns'], fmOverPredicts: false });
  });

  it('a 99 km/week marathon plan has no warning, also when its longest run is a quality session (owner 2026-12-20)', () => {
    const fm: PlanInput = { ...input, goal: 'FM', today: '2026-12-20', raceDate: '2027-03-21', goalTimeS: 9900, vdot: 52, currentKmPerWeek: 90, longestRunKm: 25, runsPerWeek: 6, fmPlan: '2Q' };
    expect(checkMinimums(fm, generatePlan(fm))).toEqual({ block: [], warn: [], fmOverPredicts: false });
  });

  it('flags FM over-prediction when the peak is under 60 km', () => {
    expect(checkMinimums({ ...input, goal: 'FM', currentKmPerWeek: 50 }, plan(55)).fmOverPredicts).toBe(true);
    expect(checkMinimums({ ...input, goal: 'FM', currentKmPerWeek: 50 }, plan(60)).fmOverPredicts).toBe(false);
  });

  describe('a full week of two runs (owner 2026-12-21, question 4)', () => {
    const fm: PlanInput = { ...input, goal: 'FM', today: '2026-12-13', goalTimeS: 12600, currentKmPerWeek: 50, longestRunKm: 20, runsPerWeek: 6, vdot: 50, fmPlan: '2Q' };
    const warns = (i: PlanInput, p = generatePlan(i)) => checkMinimums(i, p).warn.includes('twoRunWeek');

    it('warns when the two hard sessions leave no room for an E run', () => {
      expect(warns(fm)).toBe(true);
      expect(warns({ ...fm, fmPlan: 'basic' })).toBe(false);
      expect(warns({ ...fm, currentKmPerWeek: 60 })).toBe(false);
    });

    it('does not count a first week under 7 days or the race week', () => {
      const p = generatePlan(fm);
      const two = p.weeks.filter((w) => w.sessions.length === 2);
      expect(two.length).toBeGreaterThan(0);
      expect(warns(fm, { ...p, weeks: two.map((w) => ({ ...w, days: 6 })) })).toBe(false);
      expect(warns(fm, { ...p, weeks: two.map((w) => ({ ...w, days: 8 })) })).toBe(false);
    });

    it('stays silent when the runs are few for another reason: E runs cut by a short longest run, not by the km', () => {
      const short: PlanInput = { ...fm, today: '2026-12-27', raceDate: '2027-05-09', longRunDay: 3, vdot: 68.7, currentKmPerWeek: 48, longestRunKm: 6, fmPlan: 'cycle5' };
      const p = generatePlan(short);
      expect(p.weeks[0]).toMatchObject({ days: 7, km: 48, sessions: [{ kind: 'quality' }, { kind: 'long' }] }); // 16 of 48 km
      expect(warns(short, p)).toBe(false);
    });
  });

  it('works on a generated plan', () => {
    const long = { ...input, raceDate: '2027-03-14' }; // 90 days: plans start at 12 weeks (84 days)
    expect(checkMinimums(long, generatePlan(long)).block).toEqual([]);
  });
});
