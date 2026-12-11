import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, mondayOf, stepKm, weekday } from '../../src/index';

describe('plan dates', () => {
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
    expect(mondayOf('2026-12-17')).toBe('2026-12-14');
    expect(mondayOf('2026-12-14')).toBe('2026-12-14');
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
