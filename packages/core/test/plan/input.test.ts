import { describe, expect, it } from 'vitest';
import { addDays, completeLongestRun, validateGoal, validateLongestRunDraft, validatePlanInput, type PlanInput } from '../../src/index';

const TODAY = '2026-12-14';
const valid: PlanInput = {
  goal: 'HM',
  today: TODAY,
  raceDate: addDays(TODAY, 84),
  goalTimeS: 6300,
  runsPerWeek: 4,
  longRunDay: 6,
  currentKmPerWeek: 30,
  longestRunKm: 12,
  vdot: 45,
};

describe('validatePlanInput', () => {
  it('accepts a valid input', () => {
    expect(validatePlanInput(valid)).toEqual([]);
  });

  it('needs the race 12 to 26 weeks out (84–182 days, both included)', () => {
    expect(validatePlanInput({ ...valid, raceDate: addDays(TODAY, 83) })).toEqual(['raceTooSoon']);
    expect(validatePlanInput({ ...valid, raceDate: addDays(TODAY, 84) })).toEqual([]);
    expect(validatePlanInput({ ...valid, raceDate: addDays(TODAY, 182) })).toEqual([]);
    expect(validatePlanInput({ ...valid, raceDate: addDays(TODAY, 183) })).toEqual(['raceTooFar']);
  });

  it('throws on an impossible date, like validateResult (dates come from a picker; audit #2)', () => {
    expect(() => validatePlanInput({ ...valid, raceDate: '2027-02-30' })).toThrow(RangeError);
    expect(() => validatePlanInput({ ...valid, today: '2026-13-01' })).toThrow(RangeError);
  });

  it('needs a VDOT the paces support (30–85), not 0 or NaN', () => {
    expect(validatePlanInput({ ...valid, vdot: 0 })).toEqual(['vdotOutOfRange']);
    expect(validatePlanInput({ ...valid, vdot: Number.NaN })).toEqual(['vdotOutOfRange']);
    expect(validatePlanInput({ ...valid, vdot: 30 })).toEqual([]);
    expect(validatePlanInput({ ...valid, vdot: 29.9 })).toEqual(['vdotOutOfRange']);
    expect(validatePlanInput({ ...valid, vdot: 85.1 })).toEqual(['vdotOutOfRange']);
  });

  it('needs 3 to 7 whole runs per week, 6 for FM (spec 5), instead of crashing on others', () => {
    const runs = (n: number) => validatePlanInput({ ...valid, runsPerWeek: n as PlanInput['runsPerWeek'] });
    expect(runs(7)).toEqual([]); // HM: the book's tables have 7 days
    expect(runs(8)).toEqual(['runsOutOfRange']);
    expect(validatePlanInput({ ...valid, goal: 'FM', goalTimeS: 14400, runsPerWeek: 7 })).toEqual(['runsOutOfRange']);
    expect(validatePlanInput({ ...valid, goal: 'FM', goalTimeS: 14400, runsPerWeek: 6 })).toEqual([]);
    expect(runs(2)).toEqual(['runsOutOfRange']);
    expect(runs(4.5)).toEqual(['runsOutOfRange']);
    expect(runs(3)).toEqual([]);
  });

  it('bounds km/week to 0–200', () => {
    expect(validatePlanInput({ ...valid, currentKmPerWeek: -1 })).toContain('kmOutOfRange');
    expect(validatePlanInput({ ...valid, currentKmPerWeek: 201, longestRunKm: 12 })).toEqual(['kmOutOfRange']);
  });

  it('needs a longest run of at least 5 km (the runner already runs 5K; 110% of less never grows past 0.5 rounding)', () => {
    expect(validatePlanInput({ ...valid, longestRunKm: 4.5 })).toEqual(['longestRunOutOfRange']);
    expect(validatePlanInput({ ...valid, longestRunKm: 5 })).toEqual([]);
  });

  it('bounds the longest run to 5–50 km and to the km/week', () => {
    expect(validatePlanInput({ ...valid, currentKmPerWeek: 20, longestRunKm: 30 })).toEqual(['longestRunOutOfRange']);
    expect(validatePlanInput({ ...valid, currentKmPerWeek: 120, longestRunKm: 51 })).toEqual(['longestRunOutOfRange']);
  });

  it('bounds the goal time like a race result (3.5 min – 6 h)', () => {
    expect(validatePlanInput({ ...valid, goalTimeS: 209 })).toEqual(['goalTimeOutOfRange']);
    expect(validatePlanInput({ ...valid, goalTimeS: 21601 })).toEqual(['goalTimeOutOfRange']);
  });

  it('reports every problem at once', () => {
    expect(validatePlanInput({ ...valid, runsPerWeek: 2 as never, raceDate: addDays(TODAY, 10) })).toEqual(['raceTooSoon', 'runsOutOfRange']);
  });
});

describe('runner-profile fields (Plan 2e-e, Q-e1)', () => {
  const fm: PlanInput = { ...valid, goal: 'FM', goalTimeS: 4 * 3600, raceDate: addDays(TODAY, 140), currentKmPerWeek: 60, longestRunKm: 30, vdot: 50 };
  const draft = (vdot: number, longest: { longestRunKm?: number; longestRunMin?: number }) => ({ ...fm, vdot, longestRunKm: undefined, ...longest });

  it('accepts the profile fields on a complete input', () => {
    expect(validatePlanInput({ ...fm, longestRunMin: 120, fastWorkouts6w: true, consistentWeeks: '6+' })).toEqual([]);
  });

  it('checks the minutes bounds on the entered field', () => {
    expect(validateLongestRunDraft(draft(50, { longestRunMin: 120 }))).toBeNull();
    expect(validateLongestRunDraft(draft(50, { longestRunMin: 19 }))).toBe('longestRunMin');
    expect(validateLongestRunDraft(draft(50, { longestRunMin: 301 }))).toBe('longestRunMin');
  });

  it('accepts a derived minutes value above 300 (km 50 at VDOT 35)', () => {
    const d = draft(35, { longestRunKm: 50 });
    expect(validateLongestRunDraft(d)).toBeNull();
    expect(completeLongestRun(d).longestRunMin).toBeGreaterThan(300);
  });

  it('says which way a derived km is outside 5-50: the minutes themselves are fine (A4)', () => {
    expect(validateLongestRunDraft(draft(30, { longestRunMin: 25 }))).toBe('longestRunMinTooShort');
    expect(validateLongestRunDraft(draft(30, { longestRunMin: 40 }))).toBe('longestRunMinTooShort'); // about 4.5 km
    expect(validateLongestRunDraft(draft(85, { longestRunMin: 300 }))).toBe('longestRunMinTooLong');
  });

  it('fills km from minutes and minutes from km at E slow pace (hard-coded for VDOT 50)', () => {
    // E slow at VDOT 50 is about 5:34/km: 150 min -> 26.5 km (floored to 0.5), 32 km -> 178 min
    expect(completeLongestRun(draft(50, { longestRunMin: 150 })).longestRunKm).toBe(26.5);
    expect(completeLongestRun(draft(50, { longestRunKm: 32 })).longestRunMin).toBe(178);
  });

  it('reaches the Final 18 long-run condition from km alone (32 km at VDOT 50 >= 120 min)', () => {
    expect(completeLongestRun(draft(50, { longestRunKm: 32 })).longestRunMin).toBeGreaterThanOrEqual(120);
  });

  it('lets km win when both are given: minutes recomputed from km', () => {
    const both = completeLongestRun(draft(50, { longestRunKm: 30, longestRunMin: 200 }));
    expect([both.longestRunKm, both.longestRunMin]).toEqual([30, 167]);
  });

  it('throws when neither is given', () => {
    expect(() => completeLongestRun(draft(50, {}))).toThrow(RangeError);
    expect(() => validateLongestRunDraft(draft(50, {}))).toThrow(RangeError);
  });

  it('does not need the fields (HM, old plans)', () => {
    expect(validatePlanInput(valid)).toEqual([]);
  });
});

describe('validateGoal (D5f)', () => {
  it('checks the goal step alone', () => {
    const g = { goal: 'FM' as const, today: '2026-12-15', raceDate: '2027-04-20', goalTimeS: 4 * 3600 };
    expect(validateGoal(g)).toEqual([]);
    expect(validateGoal({ ...g, raceDate: addDays(g.today, 83) })).toEqual(['raceTooSoon']);
    expect(validateGoal({ ...g, raceDate: addDays(g.today, 183) })).toEqual(['raceTooFar']);
  });

  it('rejects a goal time no runner can run: 4:30 read as 4 min 30 s (Review Focus 1)', () => {
    const g = { today: '2026-12-15', raceDate: '2027-04-20', goalTimeS: 270 };
    expect(validateGoal({ ...g, goal: 'FM' })).toEqual(['goalTimeOutOfRange']);
    expect(validateGoal({ ...g, goal: 'HM' })).toEqual(['goalTimeOutOfRange']);
  });

  it('validatePlanInput reports the same goal errors', () => {
    expect(validatePlanInput({ ...valid, goalTimeS: 270 })).toEqual(['goalTimeOutOfRange']);
  });
});
