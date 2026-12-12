import { describe, expect, it } from 'vitest';
import {
  addDays, easyRun, longRun, qualitySession, testSession, validatePlan,
  type Plan, type PlanInput, type Session, type SessionKind, type Step, type Week,
} from '../../src/index';

const START = '2027-01-04'; // Monday
const input: PlanInput = {
  goal: 'HM', today: START, raceDate: '2027-04-04', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6,
  currentKmPerWeek: 40, longestRunKm: 12, canRun5k: true, vdot: 45,
};

type Day = [offset: number, kind: SessionKind, steps: Step[]];
const I2 = qualitySession('I', 2.4, 255); // 2 × 1000 m
// Clean week: Tue I, Wed E, Thu E, Sat E, Sun long.
const CLEAN: Day[] = [
  [1, 'quality', I2],
  [2, 'easy', easyRun(8, false)],
  [3, 'easy', easyRun(8, false)],
  [5, 'easy', easyRun(6, true)],
  [6, 'long', longRun(9, {})],
];
const week = (i: number, km: number, days: Day[] = CLEAN): Week => {
  const start = addDays(START, i * 7);
  const sessions: Session[] = days.map(([o, kind, steps]) => ({ date: addDays(start, o), kind, steps }));
  return { index: i + 1, phase: 'III', start, days: 7, km, recovery: false, taper: false, test: false, sessions };
};
const plan = (weeks: Week[], goal: Plan['goal'] = 'HM'): Plan => ({ goal, raceDate: input.raceDate, weeks, peakKm: 44, maxLongRunKm: 9 });
const rules = (p: Plan) => validatePlan(p, input).map((v) => v.rule);

describe('validatePlan', () => {
  it('accepts a clean hand-made plan', () => {
    expect(validatePlan(plan([week(0, 40), week(1, 40), week(2, 30), week(3, 44)]), input)).toEqual([]);
  });

  it('allows one session per day', () => {
    expect(rules(plan([week(0, 40, [...CLEAN, [2, 'easy', easyRun(4, false)]])]))).toEqual(['oneSessionPerDay']);
  });

  it('10% rule uses max of previous 3 weeks', () => {
    expect(validatePlan(plan([week(0, 40), week(1, 40), week(2, 30), week(3, 45)]), input)).toEqual([{ week: 4, rule: 'tenPercent' }]);
  });

  it('limits the fast km of a session (I 9 km in a 100 km week > 8 km)', () => {
    const days: Day[] = [[1, 'quality', qualitySession('I', 9, 255)], ...CLEAN.slice(1)];
    expect(rules(plan([week(0, 100, days)]))).toEqual(['qualityLimit']);
  });

  it('allows at most 2 Q a week', () => {
    const days: Day[] = [[0, 'quality', I2], [1, 'easy', easyRun(8, false)], [2, 'quality', I2], [3, 'easy', easyRun(8, false)], [4, 'quality', I2], [5, 'easy', easyRun(6, false)], [6, 'long', longRun(9, {})]];
    expect(rules(plan([week(0, 40, days)]))).toEqual(['qualityPerWeek']);
  });

  it('keeps an E or rest day between a Q and the long run', () => {
    const days: Day[] = [[1, 'easy', easyRun(8, false)], [2, 'easy', easyRun(8, false)], [3, 'easy', easyRun(6, false)], [5, 'long', longRun(9, {})], [6, 'quality', I2]];
    expect(rules(plan([week(0, 40, days)]))).toEqual(['qSpacing']);
  });

  it('forbids R or I the day before the long run (also a spacing break)', () => {
    const days: Day[] = [[1, 'easy', easyRun(8, false)], [2, 'easy', easyRun(8, false)], [3, 'easy', easyRun(6, false)], [5, 'quality', I2], [6, 'long', longRun(9, {})]];
    expect(rules(plan([week(0, 40, days)])).sort()).toEqual(['noRIBeforeLong', 'qSpacing']);
  });

  it('keeps at least 80% of the week easy (E + M)', () => {
    const days: Day[] = [[1, 'quality', qualitySession('I', 3.2, 255)], [3, 'quality', qualitySession('T', 4, 255)]];
    expect(rules(plan([week(0, 40, days)]))).toEqual(['easyShare']);
  });

  it('caps the long run (110% of the longest run in the last 30 days)', () => {
    const days: Day[] = [...CLEAN.slice(0, 4), [6, 'long', longRun(14, {})]];
    expect(rules(plan([week(0, 60, days)]))).toEqual(['longRunCap']);
  });

  it('keeps Q away for 1 day per 3 km after the test', () => {
    const testWeek: Day[] = [[1, 'easy', easyRun(6, false)], [3, 'quality', I2], [6, 'test', testSession(10000)]];
    const next: Day[] = [[1, 'quality', I2], ...CLEAN.slice(1)];
    expect(validatePlan(plan([week(0, 30, testWeek), week(1, 33, next)]), input)).toEqual([
      { week: 2, date: '2027-01-12', rule: 'postTestRecovery' },
    ]);
  });

  it('counts an FM long run with M as a Q after the test', () => {
    const testWeek: Day[] = [[1, 'easy', easyRun(6, false)], [6, 'test', testSession(21097.5)]];
    const next: Day[] = [[2, 'easy', easyRun(8, false)], [4, 'easy', easyRun(8, false)], [6, 'long', longRun(9, { mKm: 2 })]];
    expect(validatePlan(plan([week(0, 30, testWeek), week(1, 33, next)], 'FM'), { ...input, goal: 'FM' })).toEqual([
      { week: 2, date: '2027-01-17', rule: 'postTestRecovery' },
    ]);
  });

  it('limits Q per week by runs/week (3 runs, Phase III: 1 Q)', () => {
    const twoQ: Day[] = [...CLEAN.slice(0, 2), [3, 'quality', qualitySession('T', 4, 255)], ...CLEAN.slice(3)];
    expect(validatePlan(plan([week(0, 40, twoQ)]), input)).toEqual([]);
    expect(validatePlan(plan([week(0, 40, twoQ)]), { ...input, runsPerWeek: 3 })).toEqual([{ week: 1, rule: 'qualityPerWeek' }]);
  });

  it('puts one of two Qs 2–3 days from a long run', () => {
    const far: Day[] = [[0, 'quality', I2], [2, 'quality', qualitySession('T', 4, 255)], [4, 'easy', easyRun(8, false)], [5, 'easy', easyRun(6, false)], [6, 'long', longRun(9, {})]];
    expect(validatePlan(plan([week(0, 40, far)]), input)).toEqual([{ week: 1, rule: 'q2Spacing' }]);
  });

  it('keeps every E run at most as long as the week\'s long run (owner 2026-12-11)', () => {
    const longE: Day[] = [CLEAN[0] as Day, [2, 'easy', easyRun(10, false)], ...CLEAN.slice(2)];
    expect(validatePlan(plan([week(0, 40, longE)]), input)).toEqual([{ week: 1, date: '2027-01-06', rule: 'easyLongerThanLong' }]);
  });
});
