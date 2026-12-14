import { describe, expect, it } from 'vitest';
import {
  addDays, easyRun, longRun, pacesForVdot, qualitySession, validatePlan,
  type Plan, type PlanInput, type Session, type SessionKind, type Step, type Week,
} from '../../src/index';

const START = '2027-01-04'; // Monday
const input: PlanInput = {
  goal: 'HM', today: START, raceDate: '2027-04-04', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6,
  currentKmPerWeek: 40, longestRunKm: 12, canRun5k: true, vdot: 45,
};

type Day = [offset: number, kind: SessionKind, steps: Step[]];
const P = pacesForVdot(45);
const I2 = qualitySession('I', 2.4, P); // 2 × 1000 m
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
  return { index: i + 1, phase: 'III', start, days: 7, km, recovery: false, taper: false, sessions };
};
const plan = (weeks: Week[], goal: Plan['goal'] = 'HM'): Plan => ({ goal, raceDate: input.raceDate, weeks, peakKm: 44, maxLongRunKm: 9 });
const rules = (p: Plan) => validatePlan(p, input).map((v) => v.rule);

describe('validatePlan', () => {
  it('accepts a clean hand-made plan', () => {
    expect(validatePlan(plan([week(0, 40), week(1, 40), week(2, 36), week(3, 44)]), input)).toEqual([]); // HM long run ≤ 25%
  });

  it('allows one session per day', () => {
    expect(rules(plan([week(0, 40, [...CLEAN, [2, 'easy', easyRun(4, false)]])]))).toEqual(['oneSessionPerDay']);
  });

  it('has no 10% rule (owner 2026-12-14: Daniels does not use it)', () => {
    expect(validatePlan(plan([week(0, 40), week(1, 56)]), input)).toEqual([]);
  });

  it('limits the fast km of a session (I 9 km in a 100 km week > 8 km)', () => {
    const days: Day[] = [[1, 'quality', qualitySession('I', 9, P)], ...CLEAN.slice(1)];
    expect(rules(plan([week(0, 100, days)]))).toEqual(['qualityLimit']);
  });

  it('allows at most 2 Q a week for FM', () => {
    const days: Day[] = [[0, 'quality', I2], [1, 'easy', easyRun(8, false)], [2, 'quality', I2], [3, 'easy', easyRun(8, false)], [4, 'quality', I2], [5, 'easy', easyRun(6, false)], [6, 'long', longRun(9, {})]];
    expect(rules(plan([week(0, 40, days)], 'FM'))).toEqual(['qualityPerWeek']);
  });

  it('allows 3 Q a week for HM (2 with 3 runs), the M long-run day counting (DANIELS Ch.13)', () => {
    const m: Day = [6, 'long', [{ zone: 'E', distanceM: 3000 }, { zone: 'M', distanceM: 6000 }]];
    const three: Day[] = [[0, 'quality', I2], [2, 'quality', I2], [4, 'quality', I2], [6, 'long', longRun(9, {})]];
    expect(rules(plan([week(0, 40, three)]))).toEqual([]);
    expect(rules(plan([week(0, 40, [...three.slice(0, 3), m])]))).toEqual(['qualityPerWeek']);
    expect(validatePlan(plan([week(0, 40, three)]), { ...input, runsPerWeek: 3 }).map((v) => v.rule)).toEqual(['qualityPerWeek']);
  });

  it('keeps an E or rest day between a Q and the long run', () => {
    const days: Day[] = [[1, 'easy', easyRun(8, false)], [2, 'easy', easyRun(8, false)], [3, 'easy', easyRun(6, false)], [5, 'long', longRun(9, {})], [6, 'quality', I2]];
    expect(rules(plan([week(0, 40, days)], 'FM'))).toEqual(['qSpacing']);
    // HM: the book puts Q on consecutive days (Phase III), so no spacing rule.
    expect(rules(plan([week(0, 40, days)]))).toEqual([]);
  });

  it('forbids R or I the day before the long run in FM (also a spacing break); HM follows the book (week 9)', () => {
    const days: Day[] = [[1, 'easy', easyRun(8, false)], [2, 'easy', easyRun(8, false)], [3, 'easy', easyRun(6, false)], [5, 'quality', I2], [6, 'long', longRun(9, {})]];
    expect(rules(plan([week(0, 40, days)], 'FM')).sort()).toEqual(['noRIBeforeLong', 'qSpacing']);
    expect(rules(plan([week(0, 40, days)]))).toEqual([]);
  });

  it('has no ≥ 80% easy rule (owner 2026-12-14: not in the book)', () => {
    const days: Day[] = [[1, 'quality', qualitySession('I', 3.2, P)], [3, 'quality', qualitySession('T', 4, P)]];
    expect(rules(plan([week(0, 40, days)]))).toEqual([]);
  });

  it('limits continuous T to 20 min (DANIELS Fig 4.1)', () => {
    const t = (min: number): Step[] => [{ zone: 'T', distanceM: Math.round(((min * 60) / P.T) * 1000) }];
    expect(rules(plan([week(0, 100, [[1, 'quality', t(20)], ...CLEAN.slice(1)])]))).toEqual([]);
    expect(rules(plan([week(0, 100, [[1, 'quality', t(25)], ...CLEAN.slice(1)])]))).toEqual(['qualityLimit']);
  });

  it('allows M up to 30% of a week under 64 km, and 20% from 64 km (DANIELS p354)', () => {
    const m = (km: number): Day => [3, 'quality', [{ zone: 'M', distanceM: km * 1000 }]];
    const days = (km: number): Day[] => [CLEAN[1] as Day, m(km), CLEAN[3] as Day, CLEAN[4] as Day];
    expect(rules(plan([week(0, 50, days(15))]))).toEqual([]);
    expect(rules(plan([week(0, 80, days(16))]))).toEqual([]);
    expect(rules(plan([week(0, 80, days(17))]))).toEqual(['qualityLimit']);
  });

  it('caps the long run (110% of the longest run in the last 30 days)', () => {
    const days: Day[] = [...CLEAN.slice(0, 4), [6, 'long', longRun(14, {})]];
    expect(rules(plan([week(0, 60, days)]))).toEqual(['longRunCap']);
  });

  it('limits FM Q per week by runs/week (3 runs, Phase III: 1 Q)', () => {
    const twoQ: Day[] = [...CLEAN.slice(0, 2), [3, 'quality', qualitySession('T', 4, P)], ...CLEAN.slice(3)];
    expect(validatePlan(plan([week(0, 40, twoQ)], 'FM'), input)).toEqual([]);
    expect(validatePlan(plan([week(0, 40, twoQ)], 'FM'), { ...input, runsPerWeek: 3 })).toEqual([{ week: 1, rule: 'qualityPerWeek' }]);
  });

  it('puts one of two Qs 2–3 days from a long run', () => {
    const far: Day[] = [[0, 'quality', I2], [2, 'quality', qualitySession('T', 4, P)], [4, 'easy', easyRun(8, false)], [5, 'easy', easyRun(6, false)], [6, 'long', longRun(9, {})]];
    expect(validatePlan(plan([week(0, 40, far)]), input)).toEqual([{ week: 1, rule: 'q2Spacing' }]);
  });

  it('keeps every E run at most as long as the week\'s long run (owner 2026-12-11)', () => {
    const longE: Day[] = [CLEAN[0] as Day, [2, 'easy', easyRun(10, false)], ...CLEAN.slice(2)];
    expect(validatePlan(plan([week(0, 40, longE)]), input)).toEqual([{ week: 1, date: '2027-01-06', rule: 'easyLongerThanLong' }]);
  });
});
