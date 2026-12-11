import { describe, expect, it } from 'vitest';
import { RESULT_AGE, RESULT_LIMITS, VDOT_LIMITS } from '../src/index';

describe('rules', () => {
  it('bounds a race result to 1500 m – 42.195 km and 3.5 min – 6 h', () => {
    expect(RESULT_LIMITS).toEqual({
      minDistanceM: 1500,
      maxDistanceM: 42195,
      minDurationS: 210,
      maxDurationS: 21600,
    });
  });

  it('accepts a result only when its VDOT is 39 to 85, both included', () => {
    expect(VDOT_LIMITS).toEqual({ min: 39, max: 85 });
  });

  it('warns after 6 weeks and treats results older than 12 weeks as stale', () => {
    expect(RESULT_AGE).toEqual({ warnAfterDays: 42, staleAfterDays: 84 });
  });
});
