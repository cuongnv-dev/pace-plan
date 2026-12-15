import { describe, expect, it } from 'vitest';
import { generatePlan, sessionKm, validatePlan, zoneKm, type PlanInput } from '../../src/index';

const base: PlanInput = {
  goal: 'HM',
  today: '2026-12-14',
  raceDate: '2027-03-14', // 90 days: the shortest plan is 12 weeks (84 days)
  goalTimeS: 6300,
  runsPerWeek: 4,
  longRunDay: 6,
  currentKmPerWeek: 30,
  longestRunKm: 10,
  canRun5k: true,
  vdot: 45,
};

describe('generatePlan', () => {
  it('throws on an input validatePlanInput rejects', () => {
    expect(() => generatePlan({ ...base, canRun5k: false })).toThrow(/cannotRun5k/);
  });

  it('replaces Q below the floor with E + strides (HM, 20 km/week, 3 runs)', () => {
    // 20 km: T 10% = 2 km < the 3 km floor of a T-only session; a book T + R cell keeps a T part ≥ 1.6 km (owner 2026-12-14).
    const plan = generatePlan({ ...base, currentKmPerWeek: 20, longestRunKm: 8, runsPerWeek: 3 });
    const sessions = plan.weeks.flatMap((w) => w.sessions);
    for (const s of sessions.filter((x) => x.kind === 'quality')) {
      expect(zoneKm(s, 'T'), s.date).toBeGreaterThanOrEqual(1.6);
    }
    expect(sessions.some((s) => s.kind === 'easy' && s.steps.some((st) => st.durationS))).toBe(true);
  });

  it('caps E runs at the long run; the excess is not run (FM 2Q, 45 km, 3 runs; owner 2026-12-11)', () => {
    const plan = generatePlan({ ...base, goal: 'FM', goalTimeS: 4 * 3600, raceDate: '2027-04-04', currentKmPerWeek: 45, longestRunKm: 15, runsPerWeek: 3 });
    const withLong = plan.weeks.filter((w) => w.sessions.some((s) => s.kind === 'long'));
    expect(withLong.length).toBeGreaterThan(0);
    for (const w of withLong) {
      const long = w.sessions.find((s) => s.kind === 'long');
      for (const s of w.sessions.filter((x) => x.kind === 'easy')) expect(sessionKm(s), s.date).toBeLessThanOrEqual(long ? sessionKm(long) : 0);
    }
    // Week.km stays the planned km; the E cap only leaves the excess unrun.
    expect(withLong.some((w) => w.sessions.reduce((sum, s) => sum + sessionKm(s), 0) < w.km)).toBe(true);
  });

  it('keeps the review cases valid (recovery week N−1, easy share after the window, E vs long run)', () => {
    const cases: Partial<PlanInput>[] = [
      { runsPerWeek: 6, currentKmPerWeek: 70, longRunDay: 0, raceDate: '2027-04-06', longestRunKm: 15 },
      { runsPerWeek: 4, currentKmPerWeek: 70, longRunDay: 5, raceDate: '2027-03-17', longestRunKm: 5 },
    ];
    for (const c of cases) {
      const input = { ...base, ...c };
      const plan = generatePlan(input);
      expect(validatePlan(plan, input), JSON.stringify(c)).toEqual([]);
      for (const w of plan.weeks) {
        const long = w.sessions.find((x) => x.kind === 'long');
        for (const e of w.sessions.filter((x) => x.kind === 'easy' && long)) expect(sessionKm(e)).toBeLessThanOrEqual(sessionKm(long ?? e));
      }
    }
  });
});
