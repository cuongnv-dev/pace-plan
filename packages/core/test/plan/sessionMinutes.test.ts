import { describe, expect, it } from 'vitest';
import { pacesForVdot, sessionMinutes, type Session, type Step } from '../../src/index';

const p = pacesForVdot(50);
const of = (steps: Step[], kind: Session['kind'] = 'quality') => sessionMinutes({ date: '2027-01-04', kind, steps }, p);

describe('sessionMinutes', () => {
  it('an E run by km spans the E pace range', () => {
    expect(of([{ zone: 'E', distanceM: 10_000 }])).toEqual({ min: (10 * p.E.fast) / 60, max: (10 * p.E.slow) / 60 });
  });

  it('counts the recoveries between reps, not one after the last step', () => {
    expect(of([{ zone: 'E', durationS: 600 }, { zone: 'T', durationS: 300, distanceM: 1200, repeat: 4, recoveryS: 60, recovery: 'rest' }])).toEqual({ min: 33, max: 33 });
  });

  it('counts the rest after the last rep only before another fast step (owner 2026-12-20)', () => {
    const t: Step = { zone: 'T', durationS: 600, recoveryS: 120, recovery: 'rest' };
    const e: Step = { zone: 'E', durationS: 600 };
    expect(of([t]).min).toBe(10);
    expect(of([t, e]).min).toBe(20);
    expect(of([t, e, t]).min).toBe(32);
    expect(of([{ ...t, repeat: 2 }, t, e]).min).toBe(44);
    expect(of([{ ...t, repeat: 2 }, e]).min).toBe(32);
  });

  it('a run/walk rep keeps its walk before more easy running', () => {
    const run: Step = { zone: 'E', durationS: 300, recoveryS: 60, recovery: 'walk' };
    expect(of([run, { zone: 'E', durationS: 300 }], 'easy').min).toBe(11);
  });

  it('a jog by distance is run at E pace', () => {
    const { min, max } = of([{ zone: 'R', distanceM: 400, repeat: 5, recoveryM: 400 }]);
    expect(min).toBeCloseTo((2 * p.R + 1.6 * p.E.fast) / 60);
    expect(max).toBeCloseTo((2 * p.R + 1.6 * p.E.slow) / 60);
  });

  it('a timed jog or walk takes its time, not that of its estimated distance', () => {
    const rep: Step = { zone: 'T', durationS: 300, repeat: 3, recoveryS: 120 };
    expect(of([{ ...rep, recoveryM: 999, recovery: 'jog' }])).toEqual({ min: 19, max: 19 });
    expect(of([{ ...rep, recoveryM: 200, recovery: 'walk' }])).toEqual({ min: 19, max: 19 });
  });

  it('a walk by time counts its time; the race has no estimate', () => {
    expect(of([{ zone: 'W', durationS: 300, distanceM: 500 }]).min).toBe(5);
    expect(of([{ zone: 'race', distanceM: 42_195 }], 'race')).toEqual({ min: 0, max: 0 });
  });
});
