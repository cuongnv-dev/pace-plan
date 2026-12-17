import { describe, expect, it } from 'vitest';
import { raceTimeForVdot, shownVdot, vdotFromResult, velocityAtVo2 } from '../src/index';
import fixtures from './fixtures/vdoto2.json';

const VO2 = (v: number) => -4.6 + 0.182258 * v + 0.000104 * v * v;

describe('vdotFromResult', () => {
  // vdoto2 shows one decimal; toBeCloseTo(x, 1) allows ±0.05 (worst fixture today: 0.046).
  // If a new fixture lands just over, widen to ±0.1 per the plan and say so here.
  it.each(fixtures.results.map((r) => [r.distanceM, r.durationS, r.vdot] as const))(
    '%s m in %s s matches vdoto2 (%s)',
    (d, t, vdot) => {
      expect(vdotFromResult(d, t)).toBeCloseTo(vdot, 1);
    },
  );

  it('gives finite results at the corners of the accepted input range', () => {
    for (const d of [1500, 42195]) {
      for (const t of [210, 21600]) {
        expect(Number.isFinite(vdotFromResult(d, t))).toBe(true);
      }
    }
  });

  // The plan asked for positive results at every corner; the spec formula gives a negative VDOT at walking speed.
  it('is negative for 1500 m in 6 h (walking speed)', () => {
    expect(vdotFromResult(1500, 21600)).toBeLessThan(0);
  });

  it('is positive at the corners that are runnable', () => {
    expect(vdotFromResult(1500, 210)).toBeGreaterThan(0);
    expect(vdotFromResult(42195, 210)).toBeGreaterThan(0);
    expect(vdotFromResult(42195, 21600)).toBeGreaterThan(0);
  });
});

describe('raceTimeForVdot', () => {
  const cases = [30, 45, 60, 75].flatMap((v) => [5000, 10000, 21097.5, 42195].map((d) => [d, v] as const));

  it.each(cases)('round trips %s m at VDOT %s', (d, v) => {
    expect(Math.abs(vdotFromResult(d, raceTimeForVdot(d, v)) - v)).toBeLessThan(0.01);
  });

  it.each([
    [42195, 0.5],
    [1500, 1000],
    [5000, Number.NaN],
  ])('returns NaN when %s m at VDOT %s has no race time between 60 s and 24 h', (d, v) => {
    expect(raceTimeForVdot(d, v)).toBeNaN();
  });
});

describe('velocityAtVo2', () => {
  it.each([20, 35, 52, 80])('inverts the VO2 cost of running at VO2 %s', (vo2) => {
    const v = velocityAtVo2(vo2);
    expect(v).toBeGreaterThan(0);
    expect(VO2(v)).toBeCloseTo(vo2, 6);
  });
});

it('shownVdot is the VDOT at one decimal', () => {
  expect(shownVdot(5000, 1157)).toBe(Math.round(vdotFromResult(5000, 1157) * 10) / 10);
  expect(shownVdot(5000, 1157)).toBe(52);
});
