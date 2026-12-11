import { describe, expect, it } from 'vitest';
import { PHASE_PRIORITY, RESULT_AGE, RESULT_LIMITS, VDOT_LIMITS } from '../src/index';
import rulesSource from '../src/rules.ts?raw';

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

  it('labels every exported rule with its source', () => {
    const names = rulesSource.split('\n').filter((l) => l.startsWith('export const ')).map((l) => l.split(' ')[2]);
    expect(names.length).toBeGreaterThan(5);
    // The comment right above each export carries the label.
    const chunks = rulesSource.split(/^export const .*$/m);
    names.forEach((name, i) => {
      const comment = (chunks[i] ?? '').trimEnd().split('\n').slice(-6).join('\n');
      expect(comment, name).toMatch(/\[(DANIELS|OTHER|CHOSEN)/);
    });
  });

  it('gives each of the 24 priority numbers to exactly one phase (spec 7.3)', () => {
    const all = Object.values(PHASE_PRIORITY).flat().sort((a, b) => a - b);
    expect(all).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
  });
});
