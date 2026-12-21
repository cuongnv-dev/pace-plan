import { describe, expect, it } from 'vitest';
import {
  addDays, FM_CYCLE5, generatePlan, levelAt, sessionKm, validatePlan, validatePlanInput,
  type PlanInput, type Session,
} from '../../../src/index';

const base: PlanInput = {
  goal: 'FM', today: '2026-12-27', raceDate: '2027-05-02', goalTimeS: 3 * 3600 + 30 * 60, runsPerWeek: 6, longRunDay: 6,
  currentKmPerWeek: 80, longestRunKm: 26, vdot: 50,
};
const c5 = { ...base, fmPlan: 'cycle5' as const };
/** Fast zones of a session joined by '+' (strides carry no distance); E for a plain long run. */
const zonesOf = (s: Session | undefined): string => {
  const z = ['M', 'T', 'I', 'R'].filter((zone) => s?.steps.some((st) => st.zone === zone && st.distanceM !== undefined));
  return z.length ? z.join('+') : 'E';
};

describe('generatePlan FM (5-week cycle, Table 14.5)', () => {
  it('holds the book pattern as data', () => {
    expect(FM_CYCLE5).toEqual({ longDay: ['L', 'M', 'L', 'M', 'L'], fast: ['R', 'R', 'I', 'R', 'IR'], fastOffset: 4, tailWeeks: 3, maxQPerWeek: 3, mRoundKm: 0.5, strides: [[8, 6], [6, 8], [8, 6], [6, 8], [8, 8]] });
  });

  it('runs L/M on the long-run day, T at +3, R/I at +4 by cycle week, valid', () => {
    const input = { ...c5, today: '2026-12-26' }; // 18 weeks: book weeks 18…4 = 3 cycles; the day before them, as a plan's first day is never hard
    const plan = generatePlan(input);
    expect(plan.fmPlan).toBe('cycle5');
    expect(validatePlan(plan, input)).toEqual([]);
    const kinds = plan.weeks.slice(1, 16).map((w) => w.sessions.filter((s) => s.kind !== 'easy').map(zonesOf).join('|'));
    expect(kinds.slice(0, 5)).toEqual(['E|T|R', 'M|T|R', 'E|T|I', 'M|T|R', 'E|T|I+R']);
    expect(kinds.slice(5, 10)).toEqual(kinds.slice(0, 5));
    expect(kinds.slice(10, 15)).toEqual(kinds.slice(0, 5));
    const wk1 = plan.weeks[1];
    expect(wk1?.sessions.filter((s) => s.kind !== 'easy').map((s) => s.date)).toEqual(['2026-12-27', '2026-12-30', '2026-12-31']);
  });

  it('sizes weeks at the staircase (P fraction 1.0), VDOT now, strides on two E days', () => {
    const plan = generatePlan(c5);
    expect(plan.weeks.slice(0, 15).map((w) => w.km)).toEqual(plan.weeks.slice(0, 15).map((_, i) => levelAt(80, 6, i + 1)));
    expect(new Set(plan.weeks.map((w) => w.vdot))).toEqual(new Set([50]));
  });

  it('runs the printed strides, 8 or 6, on + 1 and + 6 of each cycle week (photo 111, p355)', () => {
    // 6 runs: + 1 is the rest day, so its strides are on the E day after it.
    const strides = generatePlan(c5).weeks.slice(0, 15).map((w) => w.sessions.filter((s) => s.kind === 'easy').flatMap((s) => s.steps[1]?.repeat ?? []));
    const cycle = [[8, 6], [6, 8], [8, 6], [6, 8], [8, 8]];
    expect(strides).toEqual([...cycle, ...cycle, ...cycle]);
  });

  it('sizes sessions from the zone limits (VDOT 50, 80 km, 6 runs)', () => {
    const plan = generatePlan(c5);
    const fastSteps = (wk: number, kind: string) => plan.weeks[wk]?.sessions.find((s) => s.kind === kind && s.date !== plan.weeks[wk]?.start && s.steps.some((st) => st.zone !== 'E'))?.steps.filter((st) => st.zone !== 'E');
    expect(plan.weeks.slice(0, 5).map((w) => w.km)).toEqual([80, 80, 80, 80, 88]);
    // M (wk 2, long-run day): 20% of 80 km = 16 km.
    expect(plan.weeks[1]?.sessions[0]?.steps.filter((st) => st.zone === 'M')).toEqual([{ zone: 'M', distanceM: 16000 }]);
    // T (+3): 10% of 80 = 8 km > 20 min at T pace -> 1600 m cruise reps, 1 min rest.
    expect(fastSteps(0, 'quality')?.[0]).toEqual({ zone: 'T', distanceM: 1600, repeat: 5, recoveryS: 60, recovery: 'rest' });
    // I + R (wk 5, 88 km): half each -> I 8% / 2 = 3.52 km -> 3 × 1000 m; R 5% / 2 = 2.2 km -> 5 × 400 m.
    const ir = plan.weeks[4]?.sessions.find((s) => s.date === addDays(plan.weeks[4]?.start ?? '', 4))?.steps.filter((st) => st.zone !== 'E');
    expect(ir?.map((st) => [st.zone, st.distanceM, st.repeat])).toEqual([['I', 1000, 3], ['R', 400, 5]]);
    const strideDays = plan.weeks[0]?.sessions.filter((s) => s.kind === 'easy' && s.steps.length === 2).map((s) => s.date);
    expect(strideDays).toHaveLength(2); // on the E days nearest + 1 and + 6 (6 runs: Monday is not an E day)
    expect(strideDays).toContain('2027-01-02');
  });

  it('ends with 2Q weeks 3–1 for the band, no strides', () => {
    const plan = generatePlan(c5);
    expect(plan.weeks.slice(-3).every((w) => w.sessions.every((s) => s.kind !== 'easy' || s.steps.length === 1))).toBe(true);
    const race = plan.weeks.at(-1)?.sessions;
    expect(race?.at(-1)).toMatchObject({ kind: 'race', date: c5.raceDate });
    expect(race?.find((s) => s.date === addDays(c5.raceDate, -7))?.steps[0]?.durationS).toBe(90 * 60);
  });

  // Review Focus 4, 5
  it('lines up 13 weeks so book week 4 is cycle week 5', () => {
    const plan = generatePlan({ ...c5, today: '2027-01-31' }); // 13 weeks
    expect(plan.weeks.slice(0, 10).map((w) => w.sessions.find((s) => s.date === addDays(w.start, 4))).map(zonesOf))
      .toEqual(['R', 'R', 'I', 'R', 'I+R', 'R', 'R', 'I', 'R', 'I+R']);
  });

  it('stays valid with 3 runs (no E day left)', () => {
    const i = { ...c5, runsPerWeek: 3 as const, currentKmPerWeek: 60, longestRunKm: 20 };
    expect(validatePlan(generatePlan(i), i)).toEqual([]);
  });

  it('gives a valid plan across a grid: runs 4–6 × km 40/80/130 × weeks 12, 18, 26 × long-run day Sat/Sun × race Sun/Wed', () => {
    const problems: string[] = [];
    let checked = 0;
    for (const runsPerWeek of [4, 5, 6] as const)
      for (const km of [40, 80, 130])
        for (const weeks of [12, 18, 26])
          for (const longRunDay of [5, 6] as const)
            for (const raceDate of ['2027-05-02', '2027-04-28']) {
              const c: PlanInput = { ...c5, runsPerWeek, currentKmPerWeek: km, longestRunKm: Math.min(km / 3, 32), raceDate, today: addDays(raceDate, -7 * weeks), longRunDay };
              if (validatePlanInput(c).length) continue;
              checked++;
              const label = `runs=${runsPerWeek} km=${km} weeks=${weeks} long=${longRunDay} race=${raceDate}`;
              const plan = generatePlan(c);
              // Under 80 km/week the printed last weeks may be too big: the suggestion hides those plans.
              const v = validatePlan(plan, c).filter((x) => x.rule !== 'sessionsOverWeek' || km >= 80);
              if (v.length) problems.push(`${label}: ${JSON.stringify(v)}`);
              const all = plan.weeks.flatMap((w) => w.sessions);
              if (all.at(-1)?.kind !== 'race' || all.at(-1)?.date !== raceDate) problems.push(`${label}: race not last`);
              if (all.some((s) => s.kind !== 'race' && sessionKm(s) <= 0)) problems.push(`${label}: 0 km session`);
            }
    expect(checked).toBeGreaterThan(80);
    expect(problems).toEqual([]);
  });
});
