import { describe, expect, it, vi } from 'vitest';

// The 18-week sample runner fits every plan, so a hidden default is forced: plans of `broken.id` get one violation.
const broken = vi.hoisted(() => ({ id: undefined as string | undefined }));
vi.mock('../../../src/plan/validate', async (importOriginal) => {
  const m = await importOriginal<typeof import('../../../src/plan/validate')>();
  return { ...m, validatePlan: (...a: Parameters<typeof m.validatePlan>) =>
    a[0].fmPlan === broken.id ? [{ week: 1, rule: 'longRunCap' as const }] : m.validatePlan(...a) };
});
import { addDays, completeLongestRun, generatePlan, planVolume, sessionKm, suggestFmPlan, TIME_PLANS, validatePlan, type ConsistentWeeks, type PlanInput } from '../../../src/index';

const base: PlanInput = {
  goal: 'FM', today: '2026-12-27', raceDate: '2027-05-02', goalTimeS: 3 * 3600 + 30 * 60, runsPerWeek: 6, longRunDay: 6,
  currentKmPerWeek: 80, longestRunKm: 26, vdot: 50,
};
// 18 weeks to race.
const fit = { ...base, runsPerWeek: 6 as const, currentKmPerWeek: 80, longestRunMin: 150, fastWorkouts6w: true, consistentWeeks: '6+' as const };
const ids = (list: { id: string }[]) => list.map((o) => o.id);

describe('suggestFmPlan (spec 7.3)', () => {
  it('says which rule picked the default (D5h)', () => {
    expect(suggestFmPlan(fit).pickedBy).toBe('shortWindow');
    expect(suggestFmPlan({ ...fit, today: '2026-11-29' }).pickedBy).toBe('longWindow');
    expect(suggestFmPlan({ ...fit, currentKmPerWeek: 130, longestRunKm: 32 }).pickedBy).toBe('final18');
    expect(suggestFmPlan({ ...fit, fastWorkouts6w: false, currentKmPerWeek: 35, longestRunKm: 15 }).pickedBy).toBe('noFast');
    expect(suggestFmPlan({ ...fit, currentKmPerWeek: 35, longestRunKm: 15 }).pickedBy).toBe('lowKm');
    expect(suggestFmPlan({ ...fit, consistentWeeks: '4-5' }).pickedBy).toBe('steady');
    expect(suggestFmPlan({ ...fit, consistentWeeks: '<4' }).pickedBy).toBe('fallback');
  });

  it('suggests 2Q for a consistent 6-run runner, 18 weeks, offering Basic, 2Q, 4-week, 5-week', () => {
    const s = suggestFmPlan(fit);
    expect(s.default).toBe('2Q');
    expect(ids(s.offered)).toEqual(['basic', '2Q', 'cycle4', 'cycle5']);
    expect(ids(s.hidden)).toEqual(['final18', 'final18Time', 'final12']);
    expect(s.offered.find((o) => o.id === '2Q')?.reasons).toEqual(['fiveRuns', 'consistent', 'shortWindow']);
  });

  it('suggests Basic with no fast workouts or under 40 km', () => {
    expect(suggestFmPlan({ ...fit, fastWorkouts6w: false }).default).toBe('basic');
    expect(suggestFmPlan({ ...fit, fastWorkouts6w: false }).offered[0]?.reasons).toEqual(['newRunner']);
    expect(suggestFmPlan({ ...fit, currentKmPerWeek: 35, longestRunKm: 15 }).default).toBe('basic');
    expect(suggestFmPlan({ ...fit, currentKmPerWeek: 35, longestRunKm: 15 }).offered[0]?.reasons).toEqual(['lowVolume']);
  });

  it('suggests Final 18 at 130 km and a 2 h 30 min long run; the time variant offered, not default', () => {
    const s = suggestFmPlan({ ...fit, currentKmPerWeek: 130, longestRunKm: 32 });
    expect(s.default).toBe('final18');
    expect(ids(s.offered)).toContain('final18Time');
    expect(s.offered.find((o) => o.id === 'final18')?.reasons).toEqual(['highVolume', 'longRunTwoHours']);
  });

  it('suggests the 4-week cycle for 22 weeks', () => {
    const s = suggestFmPlan({ ...fit, today: '2026-11-29' });
    expect(s.default).toBe('cycle4');
    expect(s.offered.find((o) => o.id === 'cycle4')?.reasons).toEqual(['fiveRuns', 'longWindow']);
  });

  it('offers Final 12 only with 12–17 weeks', () => {
    const s = suggestFmPlan({ ...fit, today: '2027-01-31' }); // 13 weeks
    expect(ids(s.offered)).toContain('final12');
    expect(s.offered.find((o) => o.id === 'final12')?.reasons).toEqual(['shortWindow', 'consistent']);
    expect(suggestFmPlan({ ...fit, today: '2026-12-20' }).hidden).toContainEqual({ id: 'final12', why: 'conditions' }); // 19 weeks
  });

  it('offers 4-week but not 2Q with 4–5 consistent weeks', () => {
    const s = suggestFmPlan({ ...fit, consistentWeeks: '4-5' });
    expect(ids(s.offered)).toEqual(['basic', 'cycle4', 'cycle5']);
    expect(s.hidden).toContainEqual({ id: '2Q', why: 'conditions' });
    expect(s.default).toBe('cycle4'); // 18 weeks, 80 km: the steady runner's rule
  });

  // Owner 2026-12-21, question 3 (B35).
  it.each([60, 80, 120])('at %i km a week suggests the 4-week cycle to a runner steady for 4-5 weeks, at any number of weeks', (currentKmPerWeek) => {
    const pick = (weeks: number, consistentWeeks?: ConsistentWeeks) => {
      const s = suggestFmPlan({ ...fit, currentKmPerWeek, longestRunKm: 20, today: addDays(fit.raceDate, -7 * weeks), consistentWeeks });
      return [s.default, s.pickedBy];
    };
    expect([12, 18, 26].map((w) => pick(w, '4-5'))).toEqual([['cycle4', 'steady'], ['cycle4', 'steady'], ['cycle4', 'longWindow']]);
    expect([12, 18, 26].map((w) => pick(w, '6+'))).toEqual([['2Q', 'shortWindow'], ['2Q', 'shortWindow'], ['cycle4', 'longWindow']]);
    for (const answer of ['<4', undefined] as const) expect([12, 18, 26].map((w) => pick(w, answer)[0]), String(answer)).toEqual(['basic', 'basic', 'basic']);
  });

  // Owner 2026-12-21, question 4 (B34).
  it('marks the offered plans that have a full week of two runs: at 40 and 50 km a week, none at 60', () => {
    const marked = (currentKmPerWeek: number) =>
      [12, 18, 26].map((weeks) => {
        const i = { ...fit, currentKmPerWeek, longestRunKm: 20, longestRunMin: undefined, today: addDays(fit.raceDate, -7 * weeks) };
        const { offered } = suggestFmPlan(i);
        for (const { id, twoRunWeek } of offered) {
          const runs = generatePlan({ ...completeLongestRun(i), fmPlan: id }).weeks.slice(0, -1).map((w) => w.sessions.length);
          expect(twoRunWeek ?? false, `${currentKmPerWeek} km, ${weeks} weeks, ${id}: ${runs.join()}`).toBe(Math.min(...runs) < 3);
        }
        return offered.filter((o) => o.twoRunWeek).map((o) => o.id);
      });
    expect(marked(40)).toEqual([[], ['cycle5'], ['cycle4']]);
    expect(marked(50)).toEqual([['2Q'], ['2Q', 'cycle4'], []]);
    expect(marked(60)).toEqual([[], [], []]);
  });

  it('keeps the other rules before the steady one: no fast workouts, under 60 km, a 4-week cycle not on offer', () => {
    const steady = { ...fit, consistentWeeks: '4-5' as const };
    expect(suggestFmPlan(steady).offered.find((o) => o.id === 'cycle4')?.reasons).toEqual(['fiveRuns', 'steady']);
    expect(suggestFmPlan({ ...steady, fastWorkouts6w: false }).pickedBy).toBe('noFast');
    expect(suggestFmPlan({ ...steady, currentKmPerWeek: 59 }).pickedBy).toBe('fallback');
    expect(suggestFmPlan({ ...steady, runsPerWeek: 4 }).pickedBy).toBe('fallback');
    expect(suggestFmPlan({ ...steady, currentKmPerWeek: 130, longestRunKm: 32 }).pickedBy).toBe('final18');
  });

  it('hides 2Q, 4-week, 5-week and Final 12 below 5 runs (D9)', () => {
    const s = suggestFmPlan({ ...fit, runsPerWeek: 4, today: '2027-01-31' });
    expect(ids(s.offered)).toEqual(['basic']);
    expect(s.default).toBe('basic');
  });

  // Review Focus
  it('throws for an HM input', () => {
    expect(() => suggestFmPlan({ ...fit, goal: 'HM' })).toThrow();
  });

  it('throws for an input plan creation rejects, instead of hiding every plan as cannotFit', () => {
    expect(() => suggestFmPlan({ ...fit, vdot: 20 })).toThrow(/vdotOutOfRange/);
  });

  it('defaults to Basic when the profile fields are missing', () => {
    const old: PlanInput = { ...fit, longestRunMin: undefined, fastWorkouts6w: undefined, consistentWeeks: undefined };
    const s = suggestFmPlan(old);
    expect(s.default).toBe('basic');
    expect(ids(s.offered)).toEqual(['basic', 'cycle5']); // missing consistency = '<4'
  });

  it('hides Final 18 below 120 min long run even at 130 km', () => {
    // Minutes only: km wins when both are given, so km is left out to test the minutes.
    expect(suggestFmPlan({ ...fit, currentKmPerWeek: 130, longestRunKm: undefined, longestRunMin: 110 }).hidden)
      .toContainEqual({ id: 'final18', why: 'conditions' });
  });

  it('offers Final 18 (km and time) from a 120 min long run given in minutes only, at 130 km', () => {
    const s = suggestFmPlan({ ...fit, currentKmPerWeek: 130, longestRunKm: undefined, longestRunMin: 120 });
    expect(ids(s.offered)).toEqual(expect.arrayContaining(['final18', 'final18Time']));
    expect(s.default).toBe('final18');
  });

  it('keeps the entered minutes of a completed input: 120 min is not recomputed from the floored km', () => {
    const draft = { ...fit, currentKmPerWeek: 130, longestRunKm: undefined, longestRunMin: 120, vdot: 45 };
    const full = completeLongestRun(draft);
    expect(full).toMatchObject({ longestRunKm: 19.5, longestRunMin: 120 }); // 19.5 km alone is 118 min
    expect(suggestFmPlan(full)).toEqual(suggestFmPlan(draft));
    expect(suggestFmPlan(full).default).toBe('final18');
  });

  it('offers Final 18 by time only from 5 runs a week; the km variant stays (owner 2026-12-16)', () => {
    const high = { ...fit, currentKmPerWeek: 130, longestRunKm: 32 };
    for (const runsPerWeek of [3, 4] as const) {
      const s = suggestFmPlan({ ...high, runsPerWeek });
      expect(s.hidden).toContainEqual({ id: 'final18Time', why: 'conditions' });
      expect(s.default).toBe('final18');
    }
    expect(ids(suggestFmPlan({ ...high, runsPerWeek: 5 }).offered)).toContain('final18Time');
  });

  it('Basic, always offered, builds a valid plan at the edge (5 km/week, 3 runs, 12 weeks, VDOT 30)', () => {
    const edge: PlanInput = { ...base, today: '2027-02-07', currentKmPerWeek: 5, longestRunKm: 5, runsPerWeek: 3, vdot: 30 };
    const s = suggestFmPlan(edge);
    expect(s.default).toBe('basic');
    const i = { ...edge, fmPlan: 'basic' as const };
    expect(validatePlan(generatePlan(i), i)).toEqual([]);
  });

  it('hides both Final 18 variants below 125 km/week (time cells are uncapped, 2e-c)', () => {
    const s = suggestFmPlan({ ...fit, currentKmPerWeek: 120, longestRunKm: 32 });
    expect(s.hidden).toContainEqual({ id: 'final18', why: 'conditions' });
    expect(s.hidden).toContainEqual({ id: 'final18Time', why: 'conditions' });
  });

  it('hides a plan whose printed sessions are longer than a week: Final 12 at 50 km, not 2Q at 60 km (owner 2026-12-20)', () => {
    const twelve = { ...fit, today: '2027-02-07' };
    expect(suggestFmPlan({ ...twelve, currentKmPerWeek: 50, longestRunKm: 20 }).hidden).toContainEqual({ id: 'final12', why: 'cannotFit' });
    expect(ids(suggestFmPlan({ ...twelve, currentKmPerWeek: 110 }).offered)).toContain('final12');
    expect(ids(suggestFmPlan({ ...twelve, currentKmPerWeek: 60, longestRunKm: 20 }).offered)).toContain('2Q');
  });

  it('offers only plans whose weeks hold their Q and long sessions, and always one, across a grid', () => {
    const bad: string[] = [];
    for (const runsPerWeek of [3, 4, 5, 6] as const)
      for (const currentKmPerWeek of [20, 40, 60, 80, 100, 130, 160])
        for (const weeks of [12, 18, 26])
          for (const longRunDay of [5, 6] as const) {
            const i = { ...fit, runsPerWeek, currentKmPerWeek, longestRunKm: Math.min(currentKmPerWeek / 3, 32), today: addDays(fit.raceDate, -7 * weeks), longRunDay };
            const { offered } = suggestFmPlan(i);
            const label = `runs=${runsPerWeek} km=${currentKmPerWeek} weeks=${weeks} long=${longRunDay}`;
            if (!offered.length) bad.push(`${label}: nothing offered`);
            for (const { id } of offered) {
              if (TIME_PLANS.includes(id)) continue; // their week km is the sum of the sessions
              for (const w of generatePlan({ ...completeLongestRun(i), fmPlan: id }).weeks.filter((x) => x.days === 7).slice(0, -1)) {
                const hardKm = w.sessions.filter((s) => s.kind !== 'easy').reduce((a, s) => a + sessionKm(s), 0);
                if (hardKm > w.km + 1e-6) bad.push(`${label}: ${id} week ${w.index}`);
              }
            }
          }
    expect(bad).toEqual([]);
  });

  it('hides a plan that cannot fit, and falls back past it to Basic', () => {
    broken.id = '2Q';
    try {
      const s = suggestFmPlan(fit);
      expect(s.hidden).toContainEqual({ id: '2Q', why: 'cannotFit' });
      expect(s.default).toBe('basic');
    } finally {
      broken.id = undefined;
    }
  });

  it('hides a plan with a full week without any run', () => {
    const low = { ...fit, today: '2027-02-07', currentKmPerWeek: 20, longestRunKm: 10, longestRunMin: undefined, runsPerWeek: 5 as const, vdot: 40 };
    const s = suggestFmPlan(low);
    expect(s.hidden).toContainEqual({ id: 'final12', why: 'cannotFit' });
    for (const { id } of s.offered) {
      const weeks = generatePlan({ ...completeLongestRun(low), fmPlan: id }).weeks;
      expect(weeks.filter((w) => w.days === 7 && w.sessions.length === 0), id).toEqual([]);
    }
  });

  it('never defaults to a hidden plan (22 weeks, 4 runs → Basic)', () => {
    expect(suggestFmPlan({ ...fit, today: '2026-11-29', runsPerWeek: 4 }).default).toBe('basic');
  });

  it('every offered plan generates a valid plan for sample runners', () => {
    for (const input of [fit, { ...fit, currentKmPerWeek: 130, longestRunKm: 32 }, { ...fit, today: '2027-01-31' }]) {
      for (const { id, volume } of suggestFmPlan(input).offered) {
        const i = { ...input, fmPlan: id };
        expect(validatePlan(generatePlan(i), i)).toEqual([]);
        expect(volume, id).toEqual(planVolume(generatePlan(i))); // the size the choice screen shows is the plan's own
      }
    }
  });
});
