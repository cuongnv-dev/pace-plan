import { describe, expect, it } from 'vitest';
import { easyRun, kmForMinutes, minEasyRunKm, pacesForVdot, qualitySession, repLengthM, sessionKm, strides, type Step } from '../../src/index';

const km = (steps: Step[]) => sessionKm({ date: '2027-01-01', kind: 'quality', steps });

const P50 = pacesForVdot(50);
const P30 = pacesForVdot(30);
const minutes = (km: number, pace: number) => (km * pace) / 60;

describe('qualitySession', () => {
  it('builds I as 1000 m reps, jog by time ≤ the rep time, between 10-min E warm-up and cool-down (VDOT 50)', () => {
    const steps = qualitySession('I', 5, P50);
    const [wu, main, cd] = steps;
    expect(main).toMatchObject({ zone: 'I', distanceM: 1000, repeat: 5 });
    expect(main?.recoveryS).toBeLessThanOrEqual(P50.I); // one 1000 m rep at I pace
    expect(main?.recoveryS ?? 0).toBeGreaterThan(P50.I - 30);
    expect(wu).toEqual(cd);
    expect(minutes((wu?.distanceM ?? 0) / 1000, P50.E.slow)).toBeGreaterThanOrEqual(10);
    expect(minutes((wu?.distanceM ?? 0) / 1000, P50.E.slow)).toBeLessThan(10 + minutes(0.5, P50.E.slow));
  });

  it('uses 400 m I reps when 1000 m would take over 5 min (VDOT 30)', () => {
    expect(qualitySession('I', 4, P30)[1]).toMatchObject({ zone: 'I', distanceM: 400, repeat: 10 });
  });

  it('builds R as 400 m reps with an equal jog (VDOT 50), 200 m when 400 m takes over 2 min (VDOT 30)', () => {
    expect(qualitySession('R', 2, P50)[1]).toEqual({ zone: 'R', distanceM: 400, repeat: 5, recoveryM: 400 });
    expect(qualitySession('R', 2, P30)[1]).toEqual({ zone: 'R', distanceM: 200, repeat: 10, recoveryM: 200 });
  });

  it('runs T continuously up to 20 min, rounded down to 0.5 km', () => {
    expect(qualitySession('T', 3.2, P50)[1]).toEqual({ zone: 'T', distanceM: 3000 });
    expect(qualitySession('T', 4.5, P50)[1]).toEqual({ zone: 'T', distanceM: 4500 }); // 19.1 min
  });

  it('splits longer T into 1600 m cruise reps with 1 min rest per 5 min of the rep, in whole minutes (DANIELS p354, owner 2026-12-21)', () => {
    expect(qualitySession('T', 6, P30)[1]).toEqual({ zone: 'T', distanceM: 1600, repeat: 3, recoveryS: 120, recovery: 'rest' }); // 10:15 a rep
    expect(qualitySession('T', 8, pacesForVdot(32))[1]).toMatchObject({ recoveryS: 60 }); // 9:4x a rep
    expect(qualitySession('T', 8, P50)[1]).toEqual({ zone: 'T', distanceM: 1600, repeat: 5, recoveryS: 60, recovery: 'rest' });
  });
});

describe('easyRun', () => {
  it('adds 6 × 20 s strides after an E run, for 0 extra km', () => {
    const steps = easyRun(6, true);
    expect(steps.at(-1)).toEqual(strides(6));
    expect(strides(10)).toEqual({ zone: 'R', durationS: 20, repeat: 10, recoveryS: 60, recovery: 'rest' });
    expect(km(steps)).toBe(6);
    expect(easyRun(6, false)).toEqual([{ zone: 'E', distanceM: 6000 }]);
  });
});

describe('time and rep helpers', () => {
  it('rounds minutes at a pace up to 0.5 km', () => {
    expect(kmForMinutes(30, 447)).toBe(4.5); // 4.03 km
    expect(kmForMinutes(30, 450)).toBe(4); // exactly 4 km
  });

  it('makes the shortest E run 30 min at the slow E pace (DANIELS p83)', () => {
    const slow = P30.E.slow;
    expect(minutes(minEasyRunKm(slow), slow)).toBeGreaterThanOrEqual(30);
    expect(minutes(minEasyRunKm(slow) - 0.5, slow)).toBeLessThan(30);
  });

  it('picks the rep length by the book caps: I ≤ 5 min, R ≤ 2 min', () => {
    expect(repLengthM('I', 300)).toBe(1000);
    expect(repLengthM('I', 301)).toBe(400);
    expect(repLengthM('R', 300)).toBe(400);
    expect(repLengthM('R', 301)).toBe(200);
  });
});
