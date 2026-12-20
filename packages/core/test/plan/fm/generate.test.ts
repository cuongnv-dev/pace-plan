import { describe, expect, it } from 'vitest';
import { generateTwoQ, type TwoQProgram } from '../../../src/plan/fm/generate';
import {
  addDays, daysBetween, easyCapKm, generatePlan, levelAt, minEasyRunKm, pacesForVdot, sessionKm, validatePlan, validatePlanInput, VDOT_LIMITS, zoneKm,
  type PlanInput, type Session, type Week,
} from '../../../src/index';

const base: PlanInput = {
  goal: 'FM', today: '2026-12-27', raceDate: '2027-05-02', goalTimeS: 3 * 3600 + 30 * 60, runsPerWeek: 6, longRunDay: 6,
  currentKmPerWeek: 80, longestRunKm: 26, vdot: 50,
};
const hardDates = (w?: Week) => (w?.sessions ?? []).filter((s) => s.kind !== 'easy').map((s) => s.date);

describe('generatePlan FM (2Q, Table 14.3)', () => {
  it('runs the printed long runs past 25% of the week, up to 110% of the last one (owner 2026-12-20)', () => {
    const input: PlanInput = { ...base, today: '2026-12-20', raceDate: '2027-04-11', runsPerWeek: 5, currentKmPerWeek: 100, longestRunKm: 25, vdot: 52 };
    const plan = generatePlan(input);
    expect(validatePlan(plan, input)).toEqual([]);
    // Band 3 prints 120, 120, 130, 150, 150 min; week 7's 27.5 km is cut to 110% of 24.
    expect(plan.weeks.flatMap((w) => w.sessions.filter((s) => s.kind === 'long').map((s) => [w.km, sessionKm(s)]))).toEqual([[90, 22], [80, 22], [90, 24], [90, 26], [90, 27.5]]);
  });

  it('follows 2Q: Q1 Sundays at race − 7w, Q2 three days later, valid', () => {
    const plan = generatePlan(base);
    expect(plan.fmPlan).toBe('2Q');
    expect(validatePlan(plan, base)).toEqual([]);
    expect(hardDates(plan.weeks[0])).toEqual(['2026-12-27', '2026-12-30']);
  });

  it('uses VDOT − 2, − 1, 0 by block (DANIELS p321)', () => {
    expect(generatePlan(base).weeks.map((w) => w.vdot)).toEqual([...Array(6).fill(48), ...Array(6).fill(49), ...Array(6).fill(50)]);
  });

  it('sizes weeks by min(p × P, staircase)', () => {
    const plan = generatePlan(base);
    const P = levelAt(80, 6, 17); // 110 km → band 3 (≤ 113); p: week 18 0.8, week 12 1.0, week 2 0.8 (band 3)
    expect(plan.peakKm).toBe(P);
    for (const [i, p] of [[1, 0.8], [7, 1.0], [17, 0.8]] as const) {
      expect(plan.weeks[i - 1]?.km).toBe(Math.floor(Math.min(p * P, levelAt(80, 6, i))));
    }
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
  it('stays valid at 30–45 km with 5 runs (band 1, cut cells become E + strides)', () => {
    for (const km of [30, 45]) {
      const i = { ...base, currentKmPerWeek: km, longestRunKm: 12, runsPerWeek: 5 as const };
      const plan = generatePlan(i);
      expect(validatePlan(plan, i)).toEqual([]);
      expect(plan.peakKm).toBeLessThanOrEqual(65);
      // Book weeks start on the race weekday (Sunday) = Q1 (long-run day Sunday); Q2 three days later.
      const cutToE = plan.weeks.filter((w) => w.days === 7).flatMap((w) => w.sessions)
        .filter((s) => s.kind === 'easy' && s.steps.length > 1 && [0, 4].includes(daysBetween(s.date, base.raceDate) % 7));
      // 30 km: some cells keep nothing fast and become E + strides; at 45 km every band-1 cell keeps a fast part.
      if (km === 30) expect(cutToE.length).toBeGreaterThan(0);
    }
  });

  it('keeps the race-week E runs at the book\'s minutes, even past the last long run (owner 2026-12-14)', () => {
    const i = { ...base, currentKmPerWeek: 30, longestRunKm: 12 };
    const plan = generatePlan(i);
    const w = plan.weeks.at(-1)?.sessions ?? [];
    const lastLong = plan.weeks.flatMap((x) => x.sessions).filter((s) => s.kind === 'long').at(-1);
    const day7 = w.find((s) => daysBetween(s.date, i.raceDate) === 7);
    expect(day7?.steps[0]?.durationS).toBe(5400);
    expect(sessionKm(day7 as Session)).toBeGreaterThan(sessionKm(lastLong as Session));
    expect(validatePlan(plan, i)).toEqual([]);
  });

  it('keeps the race-week day-5 T at 45 km with 3 runs, sized by the race week\'s total km (D10)', () => {
    // The two E runs at the book's minutes + the cell size the week; the T stays above its 3 km floor.
    const i = { ...base, currentKmPerWeek: 45, longestRunKm: 15, runsPerWeek: 3 as const, vdot: 55 };
    const plan = generatePlan(i);
    const day5 = plan.weeks.at(-1)?.sessions.find((s) => daysBetween(s.date, i.raceDate) === 5);
    expect(day5?.kind).toBe('quality');
    expect(day5 && zoneKm(day5, 'T')).toBeGreaterThan(0);
    expect(validatePlan(plan, i)).toEqual([]);
  });

  it('keeps Q1 on a Saturday long-run day before a Sunday race, and stays valid for a Wednesday race', () => {
    const sat = { ...base, longRunDay: 5 as const };
    expect(hardDates(generatePlan(sat).weeks[0])).toEqual(['2026-12-29', '2027-01-02']); // Q2 wraps: Sat + 3 → Tue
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

  it('drops E runs that cannot reach 30 min under the last long run, but keeps race-week book minutes (owner 2026-12-14)', () => {
    // 10 km/week, longest run 5 km, VDOT 30: the long runs stay under the 30-min E minimum, so no E run fits before race week.
    const i = { ...base, runsPerWeek: 3 as const, currentKmPerWeek: 10, longestRunKm: 5, vdot: 30, today: '2027-02-07' }; // 12 weeks
    const plan = generatePlan(i);
    expect(validatePlan(plan, i)).toEqual([]);
    let lastLong: Session | undefined;
    for (const w of plan.weeks.slice(0, -1)) {
      lastLong = w.sessions.find((s) => s.kind === 'long') ?? lastLong;
      const minE = minEasyRunKm(pacesForVdot(w.vdot ?? i.vdot).E.slow);
      if (easyCapKm(lastLong, i) < minE) expect(w.sessions.filter((s) => s.kind === 'easy'), `week ${w.index}`).toEqual([]);
    }
    expect(easyCapKm(lastLong, i)).toBeLessThan(minEasyRunKm(pacesForVdot(i.vdot).E.slow));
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
                  const v = validatePlan(plan, c);
                  if (v.length) problems.push(`${label}: ${JSON.stringify(v)}`);
                  const all = plan.weeks.flatMap((w) => w.sessions);
                  if (all.at(-1)?.kind !== 'race' || all.at(-1)?.date !== raceDate) problems.push(`${label}: race not last`);
                  let lastLong: Session | undefined;
                  plan.weeks.forEach((w, k) => {
                    const prev = plan.weeks[k - 1];
                    if (prev && w.start !== addDays(prev.start, prev.days)) problems.push(`${label} week ${w.index}: not contiguous`);
                    const minE = minEasyRunKm(pacesForVdot(w.vdot ?? vdot).E.slow);
                    lastLong = w.sessions.find((s) => s.kind === 'long') ?? lastLong;
                    for (const s of w.sessions) {
                      if (sessionKm(s) <= 0 && s.kind !== 'race') problems.push(`${label} ${s.date}: 0 km`);
                      if (s.kind !== 'easy') continue;
                      if (sessionKm(s) < minE - 1e-6) problems.push(`${label} ${s.date}: E under 30 min`);
                      if (!/^E(,R)?$/.test(s.steps.map((st) => st.zone).join())) problems.push(`${label} ${s.date}: E steps`);
                      // Race week keeps the book's minutes (owner 2026-12-14).
                      if (w !== plan.weeks.at(-1) && lastLong && sessionKm(s) > sessionKm(lastLong) + 1e-6) problems.push(`${label} ${s.date}: E longer than the long run`);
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
  it('caps the 32–35 km long runs at 40 km/week', () => {
    const i = { ...base, fmPlan: 'final12' as const, today: '2027-02-07', currentKmPerWeek: 40, longestRunKm: 15 };
    const plan = generatePlan(i);
    expect(validatePlan(plan, i)).toEqual([]);
    expect(plan.maxLongRunKm).toBeLessThan(32);
  });
  it('puts 6 base weeks before book week 12 for an 18-week race', () => {
    const plan = generatePlan({ ...base, fmPlan: 'final12' });
    expect(plan.weeks.slice(0, 6).every((w) => w.sessions.every((s) => s.kind === 'easy'))).toBe(true);
    expect((plan.weeks[6]?.sessions ?? []).filter((s) => s.kind !== 'easy')).toHaveLength(2);
  });
});
