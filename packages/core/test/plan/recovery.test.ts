import { describe, expect, it } from 'vitest';
import { generatePlan, pacesForVdot, type FmPlanId, type PlanInput, type Step } from '../../src/index';

const base: PlanInput = {
  goal: 'FM', today: '2026-12-14', raceDate: '2027-04-18', goalTimeS: 12600, runsPerWeek: 6, longRunDay: 6,
  currentKmPerWeek: 80, longestRunKm: 28, longestRunMin: 150, vdot: 50, fastWorkouts6w: true, consistentWeeks: '6+',
};
const steps = (input: PlanInput): Step[] => generatePlan(input).weeks.flatMap((w) => w.sessions.flatMap((s) => s.steps));
const kinds = (list: Step[], zone: Step['zone']) => [...new Set(list.filter((s) => s.zone === zone && s.recoveryS).map((s) => s.recovery))].sort();

describe('recovery between reps says what the runner does', () => {
  const plans: [string, PlanInput][] = [
    ['HM', { ...base, goal: 'HM', goalTimeS: 5700, raceDate: '2027-05-30' }],
    ...(['basic', '2Q', 'cycle4', 'cycle5', 'final18', 'final18Time', 'final12'] as FmPlanId[]).map((fmPlan): [string, PlanInput] => [
      fmPlan,
      { ...base, fmPlan, ...(fmPlan === 'final12' ? { raceDate: '2027-03-14' } : {}), ...(fmPlan.startsWith('final18') ? { currentKmPerWeek: 130 } : {}) },
    ]),
  ];
  it.each(plans)('%s: every timed recovery has its kind, and only those', (_, input) => {
    for (const s of steps(input)) expect(s.recovery !== undefined, JSON.stringify(s)).toBe(s.recoveryS !== undefined);
  });

  it.each(plans)('%s: a timed jog holds its metres at the slow E pace of the week, a walk at 6 km/h, a rest none', (_, input) => {
    for (const w of generatePlan(input).weeks) {
      const slow = pacesForVdot(w.vdot ?? input.vdot).E.slow;
      for (const s of w.sessions.flatMap((x) => x.steps)) {
        if (!s.recoveryS) continue;
        const m = s.recovery === 'jog' ? Math.floor((s.recoveryS / slow) * 1000) : s.recovery === 'walk' ? s.recoveryS / 0.6 : undefined;
        expect(s.recoveryM, JSON.stringify(s)).toBe(m === undefined ? undefined : Math.round(m));
      }
    }
  });

  it('Basic walks between reps and rests between strides (Table 14.2, p316)', () => {
    const list = steps({ ...base, fmPlan: 'basic' });
    expect(kinds(list, 'E')).toEqual(['walk']);
    expect(kinds(list, 'T')).toEqual(['walk']);
    expect(kinds(list, 'R')).toEqual(['rest']);
  });

  it('a T rep the 2Q table prints with an E jog is a jog: race week 5 × 800 m T (Table 14.3)', () => {
    const t = steps({ ...base, currentKmPerWeek: 45, longestRunKm: 20, fmPlan: '2Q' }).filter((s) => s.zone === 'T' && s.distanceM === 800);
    expect(t.length).toBeGreaterThan(0);
    for (const s of t) expect(s).toMatchObject({ recoveryS: 120, recovery: 'jog' });
  });

  it('HM rests between T reps and jogs between I reps (Tables 13.1–13.3)', () => {
    const list = steps({ ...base, goal: 'HM', goalTimeS: 5700, raceDate: '2027-05-30' });
    expect(kinds(list, 'T')).toEqual(['rest']);
    expect(kinds(list, 'I')).toEqual(['jog']);
  });

  it('strides rest 1 min, 45 s in HM Phase I (p300, p320)', () => {
    const strides = (input: PlanInput, phase: (p: string) => boolean) =>
      generatePlan(input).weeks.filter((w) => phase(w.phase)).flatMap((w) => w.sessions.flatMap((s) => s.steps)).filter((s) => s.zone === 'R' && !s.distanceM);
    const hm: PlanInput = { ...base, goal: 'HM', goalTimeS: 5700, raceDate: '2027-05-30' };
    expect(new Set(strides(hm, (p) => p === 'I').map((s) => s.recoveryS))).toEqual(new Set([45]));
    expect(new Set(strides(hm, (p) => p !== 'I').map((s) => s.recoveryS))).toEqual(new Set([60]));
    expect(new Set(strides({ ...base, fmPlan: '2Q' }, () => true).map((s) => s.recoveryS))).toEqual(new Set([60]));
  });
});
