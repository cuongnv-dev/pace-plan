import { describe, expect, it } from 'vitest';
import { assertIsoDate, addDays, daysBetween, stepKm, trainingWeekCount, weekday, weekSessionsKm, type Session, type Week } from '../../src/index';

describe('plan dates', () => {
  it('names no date in the error: it can reach Expo as crash text', () => {
    expect(() => assertIsoDate('2026-02-30')).toThrow(/^Bad date, expected YYYY-MM-DD$/);
  });

  it('adds days across a DST change without shifting the date', () => {
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('counts days between two dates, b minus a', () => {
    expect(daysBetween('2026-12-31', '2027-01-04')).toBe(4);
    expect(daysBetween('2027-01-04', '2026-12-31')).toBe(-4);
  });

  it('numbers weekdays from Monday = 0 to Sunday = 6', () => {
    expect(weekday('2026-12-14')).toBe(0);
    expect(weekday('2026-12-20')).toBe(6);
  });
});

describe('step km', () => {
  it('counts reps and the jogs between them', () => {
    expect(stepKm({ zone: 'I', distanceM: 1000, repeat: 5, recoveryM: 400 })).toBeCloseTo(6.6);
    expect(stepKm({ zone: 'E', distanceM: 2000 })).toBe(2);
  });

  it('counts duration steps (strides) as 0 km', () => {
    expect(stepKm({ zone: 'R', durationS: 20, repeat: 6 })).toBe(0);
  });
});

describe('weekSessionsKm', () => {
  const run = (km: number, kind: Session['kind'] = 'easy'): Session => ({ date: '2027-01-04', kind, steps: [{ zone: 'E', distanceM: km * 1000 }] });
  const week = (sessions: Session[]): Week => ({ index: 1, phase: 'I', start: '2027-01-04', days: 7, km: 99, recovery: false, taper: false, sessions });

  it('adds the km of the sessions, floored, not the planned week km', () => {
    expect(weekSessionsKm(week([run(10), run(8.7)]))).toBe(18);
    expect(weekSessionsKm(week([]))).toBe(0);
  });

  it('leaves the race out', () => {
    expect(weekSessionsKm(week([run(5), run(21.0975, 'race')]))).toBe(5);
  });

  it('a float sum just under a whole km is not cut to the km below', () => {
    expect(weekSessionsKm(week([...Array(10)].map(() => run(0.1))))).toBe(1); // 0.1 ten times is 0.9999999999999999
  });
});

it('trainingWeekCount leaves out week 0', () => {
  const week = (index: number): Week => ({ index, phase: 'I', start: '2027-01-04', days: 7, km: 0, recovery: false, taper: false, sessions: [] });
  expect(trainingWeekCount({ weeks: [week(0), week(1), week(2)] })).toBe(2);
  expect(trainingWeekCount({ weeks: [week(1), week(2)] })).toBe(2);
});
