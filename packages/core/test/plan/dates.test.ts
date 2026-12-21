import { describe, expect, it } from 'vitest';
import { assertIsoDate, addDays, daysBetween, printedKm, sessionKm, stepKm, trainingWeekCount, weekday, weekSessionsKm, type Session, type Step, type Week } from '../../src/index';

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

describe('session km', () => {
  const session = (...steps: Step[]): Session => ({ date: '2027-01-04', kind: 'quality', steps });
  const E: Step = { zone: 'E', distanceM: 2000 };
  const jogs: Step = { zone: 'R', distanceM: 200, repeat: 4, recoveryM: 200 };

  it('counts the recovery after the last rep when another fast step follows, as the time does', () => {
    expect(sessionKm(session(E, jogs, E))).toBeCloseTo(5.4);
    expect(sessionKm(session(E, jogs, { zone: 'T', distanceM: 1600 }, E))).toBeCloseTo(7.2);
  });

  it('counts the ground of a timed jog or walk; a rest, and a plan stored without that estimate, count 0', () => {
    const I: Step = { zone: 'I', distanceM: 1000, repeat: 5, recoveryS: 180, recovery: 'jog' };
    expect(sessionKm(session(E, { ...I, recoveryM: 500 }, E))).toBeCloseTo(11);
    expect(sessionKm(session(E, I, E))).toBeCloseTo(9);
  });

  it('printedKm: the jogs by distance between the reps only', () => {
    const I: Step = { zone: 'I', distanceM: 1000, repeat: 5, recoveryS: 180, recoveryM: 500, recovery: 'jog' };
    expect(printedKm(session(E, jogs, I, E))).toBeCloseTo(2 + 1.4 + 5 + 2);
  });
});

describe('weekSessionsKm', () => {
  const run = (km: number, kind: Session['kind'] = 'easy'): Session => ({ date: '2027-01-04', kind, steps: [{ zone: 'E', distanceM: km * 1000 }] });
  const week = (sessions: Session[]): Week => ({ index: 1, phase: 'I', start: '2027-01-04', days: 7, km: 99, recovery: false, taper: false, sessions });

  it('adds the km of the sessions, to the nearest whole km, not the planned week km', () => {
    expect(weekSessionsKm(week([run(10), run(8.7)]))).toBe(19);
    expect(weekSessionsKm(week([run(10), run(8.4)]))).toBe(18);
    expect(weekSessionsKm(week([]))).toBe(0);
  });

  it('leaves the race out', () => {
    expect(weekSessionsKm(week([run(5), run(21.0975, 'race')]))).toBe(5);
  });

  it('a float sum just under a half km is not cut to the km below', () => {
    expect(weekSessionsKm(week([...Array(10)].map(() => run(0.1))))).toBe(1); // 0.1 ten times is 0.9999999999999999
    expect(weekSessionsKm(week([run(1.5), ...[...Array(10)].map(() => run(0.1))]))).toBe(3);
  });
});

it('trainingWeekCount leaves out week 0', () => {
  const week = (index: number): Week => ({ index, phase: 'I', start: '2027-01-04', days: 7, km: 0, recovery: false, taper: false, sessions: [] });
  expect(trainingWeekCount({ weeks: [week(0), week(1), week(2)] })).toBe(2);
  expect(trainingWeekCount({ weeks: [week(1), week(2)] })).toBe(2);
});
