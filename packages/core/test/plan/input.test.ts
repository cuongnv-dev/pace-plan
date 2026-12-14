import { describe, expect, it } from 'vitest';
import { addDays, validatePlanInput, type PlanInput } from '../../src/index';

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
  canRun5k: true,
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

  it('needs 3 to 6 whole runs per week (spec 5.4), instead of crashing on others', () => {
    const runs = (n: number) => validatePlanInput({ ...valid, runsPerWeek: n as PlanInput['runsPerWeek'] });
    expect(runs(7)).toEqual(['runsOutOfRange']);
    expect(runs(2)).toEqual(['runsOutOfRange']);
    expect(runs(4.5)).toEqual(['runsOutOfRange']);
    expect(runs(3)).toEqual([]);
  });

  it('blocks a runner who cannot run 5K without stopping', () => {
    expect(validatePlanInput({ ...valid, canRun5k: false })).toEqual(['cannotRun5k']);
  });

  it('bounds km/week to 0–200', () => {
    expect(validatePlanInput({ ...valid, currentKmPerWeek: -1 })).toContain('kmOutOfRange');
    expect(validatePlanInput({ ...valid, currentKmPerWeek: 201, longestRunKm: 12 })).toEqual(['kmOutOfRange']);
  });

  it('needs a longest run of at least 5 km (a 5K without stopping; 110% of less never grows past 0.5 rounding)', () => {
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
    expect(validatePlanInput({ ...valid, canRun5k: false, raceDate: addDays(TODAY, 10) })).toEqual(['raceTooSoon', 'cannotRun5k']);
  });
});
