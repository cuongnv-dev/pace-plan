import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, generatePlan, pacesForVdot, sessionKm, validatePlan, validatePlanInput, type PlanInput, type Session } from '../../../src/index';

const base: PlanInput = {
  goal: 'FM', today: '2026-12-27', raceDate: '2027-05-02', goalTimeS: 4 * 3600 + 30 * 60, runsPerWeek: 6, longRunDay: 6,
  currentKmPerWeek: 80, longestRunKm: 26, vdot: 50,
};
const basic = { ...base, fmPlan: 'basic' as const, runsPerWeek: 4 as const, currentKmPerWeek: 20, longestRunKm: 8, vdot: 32 };
/** The walks between reps at 6 km/h, plus the one after the last rep when the session ends there (else it is a W step). */
const walkKm = (s: Session) =>
  s.steps.reduce((a, st, i) => a + ((st.recoveryS ?? 0) * ((st.repeat ?? 1) - (i < s.steps.length - 1 ? 1 : 0))) / 600, 0);
const offsets = (plan: ReturnType<typeof generatePlan>, i: number) =>
  (plan.weeks[i]?.sessions ?? []).map((s) => daysBetween(plan.weeks[i]?.start ?? '', s.date));

describe('generatePlan FM (Basic, Table 14.2)', () => {
  it('lays out A, C, E + B with 4 runs, valid', () => {
    const plan = generatePlan(basic);
    expect(plan.fmPlan).toBe('basic');
    expect(validatePlan(plan, basic)).toEqual([]);
    expect(offsets(plan, 0)).toEqual([1, 2, 3, 6]); // A B C E
  });

  it('has two Q from week 9 with at least 2 E days between', () => {
    const w9 = generatePlan(basic).weeks[9];
    const q = (w9?.sessions ?? []).filter((s) => s.kind !== 'easy').map((s) => s.date);
    expect(q).toHaveLength(2);
    expect(daysBetween(q[0] ?? '', q[1] ?? '')).toBe(3);
  });

  it('stores run/walk as E and W steps by time', () => {
    expect(generatePlan(basic).weeks[0]?.sessions[0]?.steps).toEqual([{ zone: 'E', durationS: 60, distanceM: expect.any(Number), repeat: 15, recoveryS: 60, recovery: 'walk' }]);
    const wk14E = generatePlan(basic).weeks[4]?.sessions.at(-1)?.steps.at(-1); // "+ 6:00 W"
    expect(wk14E).toEqual({ zone: 'W', durationS: 360, distanceM: 600 });
  });

  it('walks after a run/walk group when more running follows', () => {
    const c = generatePlan(basic).weeks[0]?.sessions.find((s) => s.steps[0]?.repeat === 9 && s.steps.at(-1)?.repeat === 3); // 9 × 1:00 + 3 × 2:00
    expect(c?.steps.map((s) => [s.zone, s.durationS, s.repeat])).toEqual([['E', 60, 9], ['W', 60, undefined], ['E', 120, 3]]);
    const all = generatePlan(basic).weeks.flatMap((w) => w.sessions);
    for (const { steps } of all) // one walk, never two: "4 × 6 T + 10 W" prints its own
      for (const [i, s] of steps.entries()) expect(s.zone === 'W' && steps[i + 1]?.zone === 'W').toBe(false);
  });

  it('counts E minutes at E slow pace and walk minutes at 6 km/h in the week km', () => {
    const plan = generatePlan(basic);
    const eSlow = pacesForVdot(32).E.slow;
    const a = plan.weeks[0]?.sessions[0]; // 15 × 1:00 E w/ 1:00 W
    expect(a?.steps[0]?.distanceM).toBe(Math.floor((60 / eSlow) * 1000));
    const runKm = (15 * Math.floor((60 / eSlow) * 1000)) / 1000;
    expect(sessionKm(a ?? { date: '', kind: 'easy', steps: [] })).toBeCloseTo(runKm); // the walks after each rep are recoveryS, counted in the week km only
    const weekKm = (plan.weeks[0]?.sessions ?? []).reduce((s, x) => s + sessionKm(x) + walkKm(x), 0);
    expect(plan.weeks[0]?.km).toBe(Math.floor(weekKm));
    for (const w of plan.weeks.slice(0, -1)) expect(w.km, `week ${w.index}`).toBe(Math.floor(w.sessions.reduce((s, x) => s + sessionKm(x) + walkKm(x), 0)));
    expect(plan.peakKm).toBe(Math.max(...plan.weeks.map((w) => w.km)));
  });

  it('puts all five sessions on d+1, 2, 3, 5, 6 with 5 runs; a 6th run repeats the run/walk A, else 30 min E', () => {
    const five = generatePlan({ ...basic, runsPerWeek: 5 });
    expect(offsets(five, 0)).toEqual([1, 2, 3, 5, 6]);
    const six = generatePlan({ ...basic, runsPerWeek: 6 });
    const extra = (i: number) => six.weeks[i]?.sessions.find((s) => !five.weeks[i]?.sessions.some((f) => f.date === s.date));
    expect(six.weeks[0]?.sessions).toHaveLength(6);
    expect(extra(0)?.steps).toEqual(five.weeks[0]?.sessions[0]?.steps); // book wk 18: A = 15 × 1:00 E w/ 1:00 W
    expect(six.weeks[5]?.sessions.filter((s) => s.kind === 'quality')).toHaveLength(3); // wk 13: A, C, E; the 6th is easy
    expect(extra(5)?.kind).toBe('easy');
    expect(six.weeks[9]?.sessions.filter((s) => s.steps[0]?.durationS === 1800 && s.kind === 'easy')).toHaveLength(4); // wk 9: no A, 30 min E
  });

  it('keeps race-week runs apart with 3–4 runs (days 5, 7, 3, 1)', () => {
    const i = { ...basic, vdot: 30, runsPerWeek: 3 as const, longRunDay: 5 as const };
    const plan = generatePlan(i);
    const last = plan.weeks.at(-1);
    const runs = (last?.sessions ?? []).filter((s) => s.kind !== 'race');
    expect(runs.map((s) => daysBetween(s.date, i.raceDate))).toEqual([7, 5, 3]);
    const four = generatePlan({ ...i, runsPerWeek: 4 }).weeks.at(-1)?.sessions.filter((s) => s.kind !== 'race');
    expect(four?.map((s) => daysBetween(s.date, i.raceDate))).toEqual([7, 5, 3, 1]);
  });

  it('keeps a partial first week inside its own days, km from the kept sessions', () => {
    const i = { ...basic, runsPerWeek: 6 as const, today: '2027-01-01', raceDate: '2027-05-12' };
    const plan = generatePlan(i);
    expect(plan.weeks.flatMap((w) => w.sessions).filter((s) => s.date < i.today)).toEqual([]);
    const w1 = plan.weeks.find((w) => w.index === 1);
    expect(w1?.days).toBeLessThan(7);
    expect(w1?.km).toBe(Math.floor((w1?.sessions ?? []).reduce((a, s) => a + sessionKm(s) + walkKm(s), 0)));
  });

  it('puts every session inside its week and none before today, for any start weekday', () => {
    const problems: string[] = [];
    for (let lead = 0; lead < 7; lead++)
      for (const raceDate of ['2027-05-02', '2027-05-05'])
        for (const runsPerWeek of [3, 6] as const) {
          const i = { ...basic, runsPerWeek, raceDate, today: addDays(raceDate, -7 * 18 - lead) };
          for (const w of generatePlan(i).weeks)
            for (const s of w.sessions)
              if (s.date < i.today || s.date < w.start || s.date > addDays(w.start, w.days - 1)) problems.push(`${i.today} ${raceDate} wk${w.index} ${s.date}`);
        }
    expect(problems).toEqual([]);
  });

  it('leaves week 0 empty: Basic starts at its own week 18', () => {
    const wed = generatePlan({ ...basic, raceDate: '2027-05-05', currentKmPerWeek: 20, longestRunKm: 8 });
    expect(wed.weeks[0]).toMatchObject({ index: 0, km: 0, sessions: [] });
    const oneDay = generatePlan({ ...basic, today: '2027-02-06' });
    expect(oneDay.weeks[0]).toMatchObject({ index: 0, days: 1, km: 0, sessions: [] });
  });

  it('ends week 10 a day early so the week-9 long run does not follow a hard day', () => {
    const plan = generatePlan({ ...basic, runsPerWeek: 5 });
    expect(offsets(plan, 8)).toEqual([1, 2, 3, 4, 5]); // week 10: A B C D E
    expect(plan.weeks[8]?.sessions[2]).toMatchObject({ raceSlot: true }); // C, the 10K run
    expect(plan.weeks.flatMap((w) => w.sessions).filter((s) => s.raceSlot)).toHaveLength(1);
  });

  // Review Focus 1–3
  it('uses A, C, E with a day between each at 3 runs, still two Q from week 9', () => {
    const i = { ...basic, runsPerWeek: 3 as const };
    const plan = generatePlan(i);
    expect(validatePlan(plan, i)).toEqual([]);
    expect(offsets(plan, 0)).toEqual([1, 3, 6]);
    expect(plan.weeks[9]?.sessions.filter((s) => s.kind !== 'easy')).toHaveLength(2);
    expect(plan.weeks[9]?.sessions).toHaveLength(3);
  });

  it('repeats weeks 18–16 before a 24-week plan', () => {
    const plan = generatePlan({ ...basic, today: '2026-11-15' }); // 24 weeks
    expect(plan.weeks).toHaveLength(24);
    const firstSteps = (i: number) => plan.weeks[i]?.sessions[0]?.steps;
    expect([firstSteps(0), firstSteps(1), firstSteps(2)]).toEqual([firstSteps(3), firstSteps(4), firstSteps(5)]);
  });

  it('cuts the 150 min L to 110% of week 7\'s M run at VDOT 30 and stays valid', () => {
    const i = { ...basic, vdot: 30 };
    const plan = generatePlan(i);
    expect(validatePlan(plan, i)).toEqual([]);
    expect(plan.weeks.at(-4)?.sessions.find((s) => s.kind === 'long')?.steps[0]).toEqual({ zone: 'E', distanceM: 16500 }); // book wk 4
    expect(plan.warnings).toEqual(['mOverCap']); // wk 3: 2 h 15 at M
  });

  it('ends with the race week by minutes, day 5 the T session, race last', () => {
    const plan = generatePlan({ ...basic, runsPerWeek: 6 });
    const last = plan.weeks.at(-1);
    expect(last?.sessions.find((s) => s.kind === 'quality')?.steps.map((s) => [s.zone, s.durationS, s.repeat])).toEqual(
      [['E', 600, undefined], ['T', 300, 4], ['W', 120, undefined], ['E', 600, undefined]]);
    expect(last?.sessions.map((s) => [daysBetween(s.date, basic.raceDate), s.kind, s.steps[0]?.durationS])).toEqual(
      [[7, 'easy', 5400], [6, 'easy', 3600], [5, 'quality', 600], [4, 'easy', 2700], [3, 'easy', 1800], [1, 'easy', 1800], [0, 'race', undefined]]);
  });

  it('caps long runs at 110% of the longest recent run (owner 2026-12-15)', () => {
    const i = { ...basic, longestRunKm: 5 };
    const longs = generatePlan(i).weeks.flatMap((w) => w.sessions).filter((s) => s.kind === 'long');
    expect(longs.length).toBeGreaterThan(0);
    // Week 9's L 90 min (11+ km) over 110% of weeks 13–10's longest run: cut to that, its minutes dropped.
    expect(longs[0]?.steps).toEqual([{ zone: 'E', distanceM: 9000 }]);
    expect(validatePlan(generatePlan(i), i)).toEqual([]);
  });

  it('gives a valid plan across a grid: runs 3–6 × km 20/30/50 × weeks 12/18/24 × long-run day Sat/Sun × race Sun/Wed', () => {
    const problems: string[] = [];
    let checked = 0;
    for (const runsPerWeek of [3, 4, 5, 6] as const)
      for (const km of [20, 30, 50])
        for (const weeks of [12, 18, 24])
          for (const longRunDay of [5, 6] as const)
            for (const raceDate of ['2027-05-02', '2027-04-28']) {
              const c: PlanInput = { ...basic, runsPerWeek, currentKmPerWeek: km, longestRunKm: km / 3, raceDate, today: addDays(raceDate, -7 * weeks), longRunDay };
              if (validatePlanInput(c).length) continue;
              checked++;
              const label = `runs=${runsPerWeek} km=${km} weeks=${weeks} long=${longRunDay} race=${raceDate}`;
              const plan = generatePlan(c);
              const v = validatePlan(plan, c);
              if (v.length) problems.push(`${label}: ${JSON.stringify(v)}`);
              const all = plan.weeks.flatMap((w) => w.sessions);
              if (all.at(-1)?.kind !== 'race' || all.at(-1)?.date !== raceDate) problems.push(`${label}: race not last`);
              if (all.some((s) => s.kind !== 'race' && sessionKm(s) <= 0)) problems.push(`${label}: 0 km session`);
            }
    expect(checked).toBe(144);
    expect(problems).toEqual([]);
  });
});
