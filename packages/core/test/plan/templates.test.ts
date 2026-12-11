import { describe, expect, it } from 'vitest';
import { easyRun, longRun, qualitySession, sessionKm, testSession, type Step } from '../../src/index';

const km = (steps: Step[]) => sessionKm({ date: '2027-01-01', kind: 'quality', steps });

describe('qualitySession', () => {
  it('builds I as 1000 m reps with 400 m jog, between a 2 km warm-up and cool-down', () => {
    const steps = qualitySession('I', 5, 255);
    expect(steps).toEqual([
      { zone: 'E', distanceM: 2000 },
      { zone: 'I', distanceM: 1000, repeat: 5, recoveryM: 400 },
      { zone: 'E', distanceM: 2000 },
    ]);
    expect(km(steps)).toBeCloseTo(10.6);
  });

  it('builds R as 400 m reps with 400 m jog', () => {
    expect(qualitySession('R', 2, 255)[1]).toEqual({ zone: 'R', distanceM: 400, repeat: 5, recoveryM: 400 });
  });

  it('runs T under 4 km continuously, rounded down to 0.5 km', () => {
    expect(qualitySession('T', 3.2, 255)[1]).toEqual({ zone: 'T', distanceM: 3000 });
  });

  it('splits T from 4 km into 2 km reps, at most 30 min of T at creation pace', () => {
    expect(qualitySession('T', 5, 255)[1]).toEqual({ zone: 'T', distanceM: 2000, repeat: 2, recoveryM: 400 });
    // 4 × 2 km at 4:15/km = 34 min > 30 → 3 reps (25.5 min)
    expect(qualitySession('T', 8, 255)[1]).toEqual({ zone: 'T', distanceM: 2000, repeat: 3, recoveryM: 400 });
  });
});

describe('longRun', () => {
  it('is all E without extras', () => {
    expect(longRun(18, {})).toEqual([{ zone: 'E', distanceM: 18000 }]);
  });

  it('places FM M after the first 30%, the rest E', () => {
    const steps = longRun(20, { mKm: 5 });
    expect(steps).toEqual([
      { zone: 'E', distanceM: 6000 },
      { zone: 'M', distanceM: 5000 },
      { zone: 'E', distanceM: 9000 },
    ]);
    expect(km(steps)).toBe(20);
  });

  it('splits M above 8 km into 2 equal segments with 1 km E between', () => {
    const steps = longRun(20, { mKm: 10 });
    expect(steps).toEqual([
      { zone: 'E', distanceM: 6000 },
      { zone: 'M', distanceM: 5000, repeat: 2, recoveryM: 1000 },
      { zone: 'E', distanceM: 3000 },
    ]);
    expect(km(steps)).toBe(20);
  });

  it('ends an HM Phase IV long run with 2 T reps and keeps its total', () => {
    const steps = longRun(16, { hmTRepM: 2400 });
    expect(steps).toEqual([
      { zone: 'E', distanceM: 10800 },
      { zone: 'T', distanceM: 2400, repeat: 2, recoveryM: 400 },
    ]);
    expect(km(steps)).toBe(16);
  });
});

describe('easyRun and testSession', () => {
  it('adds 6 × 20 s strides after an E run, for 0 extra km', () => {
    const steps = easyRun(6, true);
    expect(steps.at(-1)).toEqual({ zone: 'R', durationS: 20, repeat: 6 });
    expect(km(steps)).toBe(6);
    expect(easyRun(6, false)).toEqual([{ zone: 'E', distanceM: 6000 }]);
  });

  it('wraps the test race in a 2 km warm-up and cool-down', () => {
    expect(testSession(10000)).toEqual([
      { zone: 'E', distanceM: 2000 },
      { zone: 'race', distanceM: 10000 },
      { zone: 'E', distanceM: 2000 },
    ]);
  });
});
