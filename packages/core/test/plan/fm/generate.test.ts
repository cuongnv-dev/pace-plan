import { describe, expect, it } from 'vitest';
import { generateTwoQ, type TwoQProgram } from '../../../src/plan/fm/generate';
import {
  addDays, daysBetween, easyCapKm, generatePlan, levelAt, minEasyRunKm, pacesForVdot, sessionKm, validatePlan, validatePlanInput, VDOT_LIMITS,
  type PlanInput, type Week,
} from '../../../src/index';

const base: PlanInput = {
  goal: 'FM', today: '2026-12-27', raceDate: '2027-05-02', goalTimeS: 3 * 3600 + 30 * 60, runsPerWeek: 6, longRunDay: 6,
  currentKmPerWeek: 80, longestRunKm: 26, vdot: 50,
};
const hardDates = (w?: Week) => (w?.sessions ?? []).filter((s) => s.kind !== 'easy').map((s) => s.date);

describe('generatePlan FM (2Q, Table 14.3)', () => {
  it('runs the printed long runs whole: printed minutes, no share of the week, no 110% (owner 2026-12-20)', () => {
    // 12 weeks, 55 km/week, longest run 15 km. Band 1 (longest week 60 km) prints at most 130, 150 and 150 min in these weeks.
    const input: PlanInput = { ...base, today: '2027-02-07', runsPerWeek: 5, currentKmPerWeek: 55, longestRunKm: 15 };
    const plan = generatePlan(input);
    expect(validatePlan(plan, input)).toEqual([]);
    const min = (m: number, vdot: number) => Math.floor((2 * m * 60) / pacesForVdot(vdot).E.slow) / 2;
    expect(plan.weeks.flatMap((w) => w.sessions.filter((s) => s.kind === 'long').map(sessionKm))).toEqual([min(130, 49), min(150, 49), min(150, 50)]);
  });

  it('follows 2Q: Q1 Sundays at race − 7w, Q2 three days later, valid', () => {
    const input = { ...base, today: '2026-12-26' }; // the day before book week 18, as a plan's first day is never hard
    const plan = generatePlan(input);
    expect(plan.fmPlan).toBe('2Q');
    expect(validatePlan(plan, input)).toEqual([]);
    expect(hardDates(plan.weeks[1])).toEqual(['2026-12-27', '2026-12-30']);
  });

  it('uses VDOT − 2, − 1, 0 by block (DANIELS p321)', () => {
    expect(generatePlan(base).weeks.map((w) => w.vdot)).toEqual([...Array(6).fill(48), ...Array(6).fill(49), ...Array(6).fill(50)]);
  });

  it('sizes weeks by min(p × staircase peak, staircase, P); P is the longest of them', () => {
    const plan = generatePlan(base);
    const top = levelAt(80, 6, 17); // 110 km, reached only in book weeks 2 and 1; p: week 18 0.8, week 12 1.0, week 2 0.8 (band 3)
    expect(plan.peakKm).toBe(levelAt(80, 6, 13)); // 105 km → band 3 (≤ 113), whose last week at 1.0 is book week 6
    for (const [i, p] of [[1, 0.8], [7, 1.0], [17, 0.8]] as const) {
      expect(plan.weeks[i - 1]?.km).toBe(Math.floor(Math.min(p * top, levelAt(80, 6, i))));
    }
  });

  it('P is the longest week the runner runs, in every program and at every length (DANIELS p320)', () => {
    for (const fmPlan of ['2Q', 'cycle4', 'cycle5', 'final12', 'final18'] as const) for (const currentKmPerWeek of [40, 63, 80, 86, 130]) for (let weeks = 12; weeks <= 26; weeks++) {
      const plan = generatePlan({ ...base, fmPlan, currentKmPerWeek, longestRunKm: 15, today: addDays(base.raceDate, -7 * weeks) });
      expect(Math.max(...plan.weeks.slice(0, -1).map((w) => w.km)), `${fmPlan}, ${currentKmPerWeek} km, ${weeks} weeks`).toBe(plan.peakKm);
    }
  });

  it('takes the lower band when P in one band makes the staircase end in the other', () => {
    // 13 weeks at 80 km: 88 km in book week 6, 96 in book week 5, the last at 1.0 in the band to 89 km; the next band's last one is book week 6.
    const plan = generatePlan({ ...base, today: addDays(base.raceDate, -7 * 13) });
    expect([levelAt(80, 6, 8), levelAt(80, 6, 9), plan.peakKm]).toEqual([88, 96, 88]);
    expect(plan.weeks[8]?.km).toBe(88); // book week 5 at 1.0: not the staircase's 96
    expect(plan.weeks[11]?.km).toBe(Math.floor(0.9 * 96)); // book week 2: 0.9 of the staircase peak in the band to 89 km, 0.8 in the next one
  });

  it('ends with the race week by minutes, day 5 the short T, the race on day 0', () => {
    const last = generatePlan(base).weeks.at(-1); // band 3: 90, 60, Q2, 50, 40, 20, 30 min; 6 runs keep days 7, 5, 6, 4, 3, 1
    expect(last?.sessions.map((s) => [daysBetween(s.date, base.raceDate), s.kind])).toEqual(
      [[7, 'easy'], [6, 'easy'], [5, 'quality'], [4, 'easy'], [3, 'easy'], [1, 'easy'], [0, 'race']]);
    expect(last?.sessions[0]?.steps[0]).toMatchObject({ zone: 'E', durationS: 90 * 60 });
  });

  it('marks optional sessions on the bold weeks (band 3: 17, 15, 12, 9, 7, 5, 3)', () => {
    const plan = generatePlan(base);
    expect(plan.weeks.filter((w) => w.sessions.some((s) => s.optional)).map((w) => 19 - w.index)).toEqual([17, 15, 12, 9, 7, 5, 3]);
  });

  it('has strides on 2 E days a week, none in weeks 2–1', () => {
    const strideDays = (w: Week) => w.sessions.filter((s) => s.kind === 'easy' && s.steps.length > 1).length;
    expect(generatePlan(base).weeks.map(strideDays)).toEqual([...Array(16).fill(2), 0, 0]);
  });

  it('takes the last 14 book weeks for a 14-week plan, and adds E-only base weeks before a 22-week plan', () => {
    const short = generatePlan({ ...base, today: '2027-01-24' }); // 14 weeks
    expect(short.weeks[0]?.vdot).toBe(48); // book week 14
    const long = generatePlan({ ...base, today: '2026-11-29' }); // 22 weeks
    expect(long.weeks.slice(0, 4).every((w) => w.phase === 'I' && w.sessions.every((s) => s.kind === 'easy'))).toBe(true);
    expect(long.weeks[4]?.sessions.filter((s) => s.kind !== 'easy')).toHaveLength(2); // book week 18
  });

  // Review Focus
  it('is too big at 30 km/week: the printed sessions of some weeks are longer than the week', () => {
    const i = { ...base, currentKmPerWeek: 30, longestRunKm: 12, runsPerWeek: 5 as const };
    const broken = validatePlan(generatePlan(i), i);
    expect(new Set(broken.map((v) => v.rule))).toEqual(new Set(['sessionsOverWeek']));
    expect(broken.map((v) => v.week)).not.toContain(18); // the race week is not checked
  });

  it('keeps the race-week E runs at the book\'s minutes (owner 2026-12-14)', () => {
    const day7 = generatePlan(base).weeks.at(-1)?.sessions.find((s) => daysBetween(s.date, base.raceDate) === 7);
    expect(day7?.steps[0]?.durationS).toBe(5400);
  });

  it('keeps Q1 on a Saturday long-run day before a Sunday race, and stays valid for a Wednesday race', () => {
    const sat = { ...base, longRunDay: 5 as const };
    expect(hardDates(generatePlan(sat).weeks[0])).toEqual(['2026-12-29', '2027-01-02']); // Q2 of book week 18, then Q1 of week 17: its own Q1 was the Saturday before the plan
    const wed = { ...base, raceDate: '2027-04-28' };
    expect(validatePlan(generatePlan(wed), wed)).toEqual([]);
  });

  it('counts week 0 km from its runs: a dropped run leaves km 0', () => {
    const plan = generatePlan({ ...base, today: '2027-01-01', raceDate: '2027-05-08', currentKmPerWeek: 30, longestRunKm: 10 });
    const w0 = plan.weeks[0];
    expect(w0?.index).toBe(0);
    expect(w0?.km).toBe(Math.floor((w0?.sessions ?? []).reduce((a, s) => a + sessionKm(s), 0)));
  });

  it('starts at book week 12 with week 0 E only (12 weeks + 2 leftover days)', () => {
    const plan = generatePlan({ ...base, today: '2027-02-05' }); // 86 days
    expect(plan.weeks[0]).toMatchObject({ index: 0, phase: 'pre' });
    expect(plan.weeks[0]?.sessions.every((s) => s.kind === 'easy')).toBe(true);
    expect(plan.weeks[1]?.vdot).toBe(49); // book week 12
  });

  it('drops E runs that cannot reach 30 min under the week\'s long run, holds them to 30 min in a week without one, and keeps race-week book minutes (owner 2026-12-14, 2026-12-21)', () => {
    // 5-week cycle at 10 km/week, longest run 5 km, VDOT 30: before its printed last weeks the long runs stay under the 30-min E minimum.
    const i = { ...base, fmPlan: 'cycle5' as const, runsPerWeek: 3 as const, currentKmPerWeek: 10, longestRunKm: 5, vdot: 30, today: '2027-02-07' }; // 12 weeks
    const plan = generatePlan(i);
    const minE = minEasyRunKm(pacesForVdot(i.vdot).E.slow);
    let withLong = 0;
    for (const w of plan.weeks.slice(1, -3)) {
      const long = w.sessions.find((s) => s.kind === 'long');
      const easy = w.sessions.filter((s) => s.kind === 'easy').map(sessionKm);
      if (long) {
        withLong++;
        expect(easyCapKm(long, i), `week ${w.index}`).toBeLessThan(minE);
        expect(easy, `week ${w.index}`).toEqual([]);
      } else expect(new Set(easy), `week ${w.index}`).toEqual(new Set([minE]));
    }
    expect(withLong).toBeGreaterThan(0);
    expect(plan.weeks.at(-1)?.sessions.filter((s) => s.kind === 'easy').length).toBeGreaterThan(0);
  });

  it('uses band 5 at 150 km with 6 runs (Q-a1)', () => {
    expect(generatePlan({ ...base, currentKmPerWeek: 150, longestRunKm: 32 }).peakKm).toBeGreaterThanOrEqual(150);
    expect(generatePlan({ ...base, currentKmPerWeek: 150, longestRunKm: 32 }).peakKm).toBeLessThanOrEqual(162); // band 5: 138–162
  });

  it('gives a valid plan across a grid: runs 3–6 × km 20–150 × weeks 12, 18, 26 × start day × long-run day Sat/Sun × race Sun/Wed', () => {
    const problems: string[] = [];
    let checked = 0;
    for (const runsPerWeek of [3, 4, 5, 6] as const)
      for (const km of [20, 45, 80, 120, 150])
        for (const longestRunKm of [5, 8, 12, Math.min(km, 30)])
        for (const weeks of [12, 18, 26])
          // Extra days before the book weeks: 0, week 0 (2, 3 days), partial week 1 (4, 6 days).
          for (const extra of [0, 2, 3, 4, 6])
            for (const longRunDay of [5, 6] as const)
              for (const raceDate of ['2027-05-02', '2027-04-28'])
                for (const vdot of [VDOT_LIMITS.min, 50, 70]) {
                  const c: PlanInput = { ...base, runsPerWeek, currentKmPerWeek: km, longestRunKm, raceDate, today: addDays(raceDate, -7 * weeks - extra), longRunDay, vdot };
                  if (validatePlanInput(c).length) continue; // over 182 days
                  checked++;
                  const label = `runs=${runsPerWeek} km=${km} longest=${longestRunKm} weeks=${weeks}+${extra} long=${longRunDay} race=${raceDate} vdot=${vdot}`;
                  const plan = generatePlan(c);
                  // Under 80 km/week some printed weeks are too big: the suggestion hides those plans.
                  const v = validatePlan(plan, c).filter((x) => x.rule !== 'sessionsOverWeek' || km >= 80);
                  if (v.length) problems.push(`${label}: ${JSON.stringify(v)}`);
                  const all = plan.weeks.flatMap((w) => w.sessions);
                  if (all.at(-1)?.kind !== 'race' || all.at(-1)?.date !== raceDate) problems.push(`${label}: race not last`);
                  plan.weeks.forEach((w, k) => {
                    const prev = plan.weeks[k - 1];
                    if (prev && w.start !== addDays(prev.start, prev.days)) problems.push(`${label} week ${w.index}: not contiguous`);
                    const minE = minEasyRunKm(pacesForVdot(w.vdot ?? vdot).E.slow);
                    // Without a long run: the 150 min of a plan that prints its long runs (owner 2026-12-21).
                    const long = w.sessions.find((s) => s.kind === 'long');
                    const maxE = long ? sessionKm(long) : w.index === 0 ? longestRunKm : (150 * 60) / pacesForVdot(w.vdot ?? vdot).E.slow;
                    for (const s of w.sessions) {
                      if (sessionKm(s) <= 0 && s.kind !== 'race') problems.push(`${label} ${s.date}: 0 km`);
                      if (s.kind !== 'easy') continue;
                      if (sessionKm(s) < minE - 1e-6) problems.push(`${label} ${s.date}: E under 30 min`);
                      if (!/^E(,R)?$/.test(s.steps.map((st) => st.zone).join())) problems.push(`${label} ${s.date}: E steps`);
                      // Race week keeps the book's minutes (owner 2026-12-14).
                      if (w !== plan.weeks.at(-1) && sessionKm(s) > maxE + 1e-6) problems.push(`${label} ${s.date}: E longer than the long run`);
                    }
                  });
                  // Race week keeps min(runs − 1, 6) runs besides the race whenever an E run fits under the last long run.
                  const raceWeek = plan.weeks.at(-1);
                  const longBefore = plan.weeks.slice(0, -1).flatMap((w) => w.sessions).filter((s) => s.kind === 'long').at(-1);
                  const raceMinE = minEasyRunKm(pacesForVdot(raceWeek?.vdot ?? vdot).E.slow);
                  const raceRuns = raceWeek?.sessions.filter((s) => s.kind !== 'race').length ?? 0;
                  if (easyCapKm(longBefore, c) >= raceMinE && raceRuns < Math.min(runsPerWeek - 1, 6)) problems.push(`${label}: race week ${raceRuns} runs`);
                }
    expect(problems.slice(0, 20)).toEqual([]);
    expect(checked).toBe(10560); // 4 longest runs × (3600 minus the 26-week starts over 182 days)
  }, 60_000);
});

describe('generateTwoQ: no-Q weeks and a missing race-week day', () => {
  const cell = { pieces: [{ z: 'E' as const, mi: 3 }, { x: 3, rep: { z: 'T' as const, mi: 1 }, rec: { restMin: 1 } }] };
  const program: TwoQProgram = {
    id: 'cycle4',
    nativeWeeks: 4,
    vdotOffset: [[1, 0]],
    bands: [{
      maxKm: 999, page: 'test',
      weeks: { 4: { p: 1, noQ: true }, 3: { p: 1, q1: cell, q2: cell } },
      race: { minutes: { 7: 90, 6: 60, 4: 50, 2: 20, 1: 30 }, q2: cell },
    }],
  };
  const input: PlanInput = { ...base, today: '2027-04-04', raceDate: '2027-05-02', currentKmPerWeek: 60 };

  it('a no-Q week is E only, strides on 2 days, a recovery week', () => {
    const w = generateTwoQ(input, program).weeks[0];
    expect(w?.recovery).toBe(true);
    expect(w?.sessions.every((s) => s.kind === 'easy')).toBe(true);
    expect(w?.sessions.filter((s) => s.steps.length > 1)).toHaveLength(2);
    expect(generateTwoQ(input, program).weeks[1]?.recovery).toBe(false);
  });

  it('the race week skips a day the band lists no minutes for', () => {
    const last = generateTwoQ(input, program).weeks.at(-1);
    expect(last?.sessions.map((s) => daysBetween(s.date, input.raceDate))).not.toContain(3);
    expect(last?.sessions.at(-1)?.kind).toBe('race');
  });

  it('backfills a missing race-week day: 5 runs keep days 7, 6, 5, 4, 1', () => {
    const last = generateTwoQ({ ...input, runsPerWeek: 5 }, program).weeks.at(-1);
    expect(last?.sessions.map((s) => daysBetween(s.date, input.raceDate))).toEqual([7, 6, 5, 4, 1, 0]);
  });
});

describe('generatePlan FM (4-week cycle, Table 14.4)', () => {
  const c4 = { ...base, fmPlan: 'cycle4' as const, today: '2026-11-01' };
  it('fills the weeks without a long run: E runs up to the long run that week would allow (owner 2026-12-21)', () => {
    // 85 km, 5 runs, VDOT 40: five E runs of 17 km, not of the last long run's 12.5 km (62.5 km in all).
    const i = { ...c4, runsPerWeek: 5 as const, currentKmPerWeek: 85, vdot: 40 };
    const plan = generatePlan(i);
    expect(validatePlan(plan, i)).toEqual([]);
    for (const w of [22, 18, 14, 10, 6]) {
      const week = plan.weeks[26 - w];
      expect([week?.km, ...(week?.sessions ?? []).map(sessionKm)], `book week ${w}`).toEqual([85, 17, 17, 17, 17, 17]);
    }
  });
  it('builds a 26-week cycle4 plan: VDOT − 3 / − 2 / − 1, E-only weeks on 26, 22, …, valid', () => {
    const plan = generatePlan(c4);
    expect(validatePlan(plan, c4)).toEqual([]);
    expect(plan.weeks.map((w) => w.vdot)).toEqual([...Array(8).fill(47), ...Array(8).fill(48), ...Array(10).fill(49)]);
    expect(plan.weeks.filter((w) => w.recovery).map((w) => 27 - w.index)).toEqual([26, 22, 18, 14, 10, 6, 2]);
    expect(plan.weeks[0]?.sessions.every((s) => s.kind === 'easy')).toBe(true);
  });
  // Review Focus 1, 2, 5
  it('cuts to the last 13 weeks with VDOT − 2 then − 1', () => {
    expect(generatePlan({ ...c4, today: '2027-01-31' }).weeks.map((w) => w.vdot)).toEqual([48, 48, 48, ...Array(10).fill(49)]);
  });
  it('never puts two hard days in a row across a NoQ week', () => {
    for (const runsPerWeek of [5, 6] as const) for (const km of [50, 90, 130]) for (const raceDate of ['2027-05-02', '2027-04-28']) {
      const i = { ...c4, runsPerWeek, currentKmPerWeek: km, longestRunKm: Math.min(km, 30), raceDate, today: addDays(raceDate, -182) };
      expect(validatePlan(generatePlan(i), i)).toEqual([]);
      const hard = generatePlan(i).weeks.flatMap((w) => w.sessions).filter((s) => s.kind !== 'easy' && s.kind !== 'race').map((s) => s.date);
      for (let k = 1; k < hard.length; k++) expect(daysBetween(hard[k - 1] ?? '', hard[k] ?? '')).toBeGreaterThan(1);
    }
  });
  it('fits band 1 race week (no day 3) with 5 runs', () => {
    const i = { ...c4, runsPerWeek: 5 as const, currentKmPerWeek: 30, longestRunKm: 12 }; // peak under 65 km: band 1
    expect(generatePlan(i).weeks.at(-1)?.sessions.map((s) => daysBetween(s.date, i.raceDate))).toEqual([7, 6, 5, 4, 1, 0]);
  });
});

describe('generatePlan FM (Final 12 weeks, Table 14.9)', () => {
  it('builds a 12-week final12 plan at VDOT now, valid', () => {
    const input = { ...base, fmPlan: 'final12' as const, today: '2027-02-07' };
    const plan = generatePlan(input);
    expect(validatePlan(plan, input)).toEqual([]);
    expect(new Set(plan.weeks.map((w) => w.vdot))).toEqual(new Set([50]));
  });
  // Review Focus 3, 4
  it('runs its 32–35 km long runs up to 150 min', () => {
    const i = { ...base, fmPlan: 'final12' as const, today: '2027-02-07', currentKmPerWeek: 100 };
    const plan = generatePlan(i);
    expect(validatePlan(plan, i)).toEqual([]);
    expect(plan.maxLongRunKm).toBe(Math.floor((2 * 150 * 60) / pacesForVdot(50).E.slow) / 2);
  });
  it('puts 6 base weeks before book week 12 for an 18-week race', () => {
    const plan = generatePlan({ ...base, fmPlan: 'final12' });
    expect(plan.weeks.slice(0, 6).every((w) => w.sessions.every((s) => s.kind === 'easy'))).toBe(true);
    expect((plan.weeks[6]?.sessions ?? []).filter((s) => s.kind !== 'easy')).toHaveLength(2);
  });
});
