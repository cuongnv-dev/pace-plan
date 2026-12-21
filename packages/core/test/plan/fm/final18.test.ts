import { describe, expect, it } from 'vitest';
import {
  addDays, daysBetween, FM_FINAL18, mOverCap, generatePlan, levelAt, longRunKm, pacesForVdot, sessionKm, validatePlan, validatePlanInput,
  type PlanInput,
} from '../../../src/index';

const base: PlanInput = {
  goal: 'FM', today: '2026-12-27', raceDate: '2027-05-02', goalTimeS: 3 * 3600 + 30 * 60, runsPerWeek: 6, longRunDay: 6,
  currentKmPerWeek: 80, longestRunKm: 26, vdot: 50,
};
const f18 = { ...base, fmPlan: 'final18' as const, currentKmPerWeek: 130, longestRunKm: 32 };

describe('generatePlan FM (Final 18 by km, Table 14.7)', () => {
  it('puts L / M on the long-run day and T on day 4, valid', () => {
    const input = { ...f18, today: '2026-12-26' }; // the day before book week 18, as a plan's first day is never hard
    const plan = generatePlan(input);
    expect(plan.fmPlan).toBe('final18');
    expect(validatePlan(plan, input)).toEqual([]);
    const wk2 = plan.weeks[2]; // only a T session, on Sunday + 3
    expect(wk2?.sessions.filter((s) => s.kind !== 'easy').map((s) => s.date)).toEqual(['2027-01-06']);
    const wk1 = plan.weeks[1]; // L 30 on Sunday, M 18 on Wednesday
    expect(wk1?.sessions.filter((s) => s.kind !== 'easy').map((s) => [s.date, s.kind])).toEqual([['2026-12-27', 'long'], ['2026-12-30', 'quality']]);
  });

  it('sizes weeks by the printed fraction of P, VDOT now', () => {
    const plan = generatePlan(f18);
    const P = plan.peakKm;
    expect(P).toBe(levelAt(130, 6, 17));
    expect(plan.weeks.slice(0, 17).map((w) => w.km)).toEqual(FM_FINAL18.fractions.map((p, i) => Math.floor(Math.min(p * P, levelAt(130, 6, i + 1)))));
    expect(new Set(plan.weeks.map((w) => w.vdot))).toEqual(new Set([50]));
  });

  it('marks the wk 3 T session as a race slot, and no other', () => {
    const plan = generatePlan(f18);
    expect(plan.weeks[2]?.sessions.find((s) => s.kind === 'quality')).toMatchObject({ raceSlot: true });
    expect(plan.weeks.flatMap((w) => w.sessions).filter((s) => s.raceSlot)).toHaveLength(1);
  });

  it('runs two sessions in the printed order, so an L may fall on the long-run day + 3; no two hard sessions closer than 3 days (CHOSEN)', () => {
    const week = (i: PlanInput, n: number) => generatePlan(i).weeks[n - 1]?.sessions.filter((s) => s.kind !== 'easy').map((s) => [s.date, s.kind]);
    expect(week(f18, 3)).toEqual([['2027-01-10', 'quality'], ['2027-01-13', 'long']]); // T 4 × 3 km, then L 30
    expect(week({ ...f18, fmPlan: 'final18Time' }, 10)).toEqual([['2027-02-28', 'quality'], ['2027-03-03', 'long']]); // TIR, then L 150
    for (const fmPlan of ['final18', 'final18Time'] as const) for (const longRunDay of [0, 1, 2, 3, 4, 5, 6] as const) {
      const hard = generatePlan({ ...f18, fmPlan, longRunDay }).weeks.flatMap((w) => w.sessions).filter((s) => s.kind !== 'easy' && s.kind !== 'race');
      hard.slice(1).forEach((s, i) => expect(daysBetween(hard[i]?.date ?? '', s.date), `${fmPlan}, ${s.date}`).toBeGreaterThanOrEqual(3));
    }
  });

  it('ends with the race week by minutes, day 5 the short T, race last', () => {
    const last = generatePlan(f18).weeks.at(-1);
    expect(last?.sessions.map((s) => [daysBetween(s.date, f18.raceDate), s.kind])).toEqual(
      [[7, 'easy'], [6, 'easy'], [5, 'quality'], [4, 'easy'], [3, 'easy'], [1, 'easy'], [0, 'race']]);
    expect(last?.sessions[3]?.steps[0]).toMatchObject({ zone: 'E', durationS: 50 * 60 }); // "400 min" read as 50 (D15)
  });

  it('takes the last 14 weeks for a 14-week plan, and adds E-only base weeks before a 22-week plan', () => {
    const short = generatePlan({ ...f18, today: '2027-01-23' }); // a day more: the first day is never hard
    // First week = week 5 from the start (14 weeks to race): L 30 + M 15, p 1.0.
    expect(short.weeks[1]?.km).toBe(Math.floor(Math.min(1 * short.peakKm, levelAt(130, 6, 1))));
    expect(short.weeks[1]?.sessions.filter((s) => s.kind !== 'easy').map((s) => s.kind)).toEqual(['long', 'quality']);
    const long = generatePlan({ ...f18, today: '2026-11-29' });
    expect(long.weeks.slice(0, 4).every((w) => w.phase === 'I' && w.sessions.every((s) => s.kind === 'easy'))).toBe(true);
    expect(long.weeks[4]?.sessions.filter((s) => s.kind !== 'easy')).toHaveLength(2); // week 1 from the start: L + M
  });

  // Review Focus 2
  it('keeps Saturday long runs with T on Tuesday, never a Q the day before an L', () => {
    const i = { ...f18, longRunDay: 5 as const };
    const plan = generatePlan(i);
    expect(validatePlan(plan, i)).toEqual([]);
    const all = plan.weeks.flatMap((w) => w.sessions);
    const wk2 = plan.weeks[1]?.sessions.filter((s) => s.kind !== 'easy').map((s) => s.date);
    expect(wk2).toEqual(['2027-01-05', '2027-01-09']); // Tuesday, then book week 3 from Saturday
    for (const l of all.filter((s) => s.kind === 'long')) {
      expect(all.find((s) => s.date === addDays(l.date, -1) && s.kind === 'quality')).toBeUndefined();
    }
  });

  it('gives a valid plan across a grid: runs 4–6 × km 40–160 × weeks 12, 18, 26 × long-run day Sat/Sun × race Sun/Wed', () => {
    const problems: string[] = [];
    let checked = 0;
    for (const runsPerWeek of [4, 5, 6] as const)
      for (const km of [40, 80, 130, 160])
        for (const weeks of [12, 18, 26])
          for (const longRunDay of [5, 6] as const)
            for (const raceDate of ['2027-05-02', '2027-04-28']) {
              const c: PlanInput = { ...f18, runsPerWeek, currentKmPerWeek: km, longestRunKm: Math.min(km / 3, 32), raceDate, today: addDays(raceDate, -7 * weeks), longRunDay };
              if (validatePlanInput(c).length) continue;
              checked++;
              const label = `runs=${runsPerWeek} km=${km} weeks=${weeks} long=${longRunDay} race=${raceDate}`;
              const plan = generatePlan(c);
              const v = validatePlan(plan, c).filter((x) => x.rule !== 'sessionsOverWeek' || km >= 80); // hidden below 125 km/week
              if (v.length) problems.push(`${label}: ${JSON.stringify(v)}`);
              const all = plan.weeks.flatMap((w) => w.sessions);
              if (all.at(-1)?.kind !== 'race' || all.at(-1)?.date !== raceDate) problems.push(`${label}: race not last`);
              if (all.some((s) => s.kind !== 'race' && sessionKm(s) <= 0)) problems.push(`${label}: 0 km session`);
            }
    expect(checked).toBeGreaterThan(100);
    expect(problems).toEqual([]);
  });
});

const f18t = { ...f18, fmPlan: 'final18Time' as const };

describe('generatePlan FM (Final 18 by time, Table 14.8)', () => {
  it('keeps the book minutes: wk 16 ME 80-60 is 80 min M then 60 min E', () => {
    const s = generatePlan(f18t).weeks[15]?.sessions.find((x) => x.kind !== 'easy');
    expect(s?.steps.map((x) => [x.zone, x.durationS])).toEqual([['M', 4800], ['E', 3600]]);
  });

  it('reports each week\'s km as its sessions\' km; the staircase only budgets the E runs (owner 2026-12-15)', () => {
    for (const i of [f18t, { ...f18t, runsPerWeek: 5 as const, today: addDays(f18t.raceDate, -150) }]) {
      const plan = generatePlan(i);
      for (const w of plan.weeks) expect(w.km, `week ${w.index}`).toBe(Math.floor(w.sessions.filter((s) => s.kind !== 'race').reduce((a, s) => a + sessionKm(s), 0)));
      expect(validatePlan(plan, i)).toEqual([]);
    }
  });

  it('budgets the last two full weeks at 0.7 and 0.65 of P, as the km table (owner 2026-12-21)', () => {
    const { peakKm, weeks } = generatePlan(f18t);
    expect(peakKm).toBe(130);
    for (const [i, p] of [[15, 0.7], [16, 0.65]] as const) {
      expect(weeks[i]?.km).toBeLessThanOrEqual(p * 130);
      expect(weeks[i]?.km).toBeGreaterThan(p * 130 - 4); // E runs in 0.5 km steps
    }
  });

  it('keeps every run and the staircase km when the E runs can hold them (audit 2026-12-16: rounding shrank the weeks)', () => {
    for (const w of generatePlan(f18t).weeks.slice(0, 15)) { // the last two full weeks budget less
      expect(w.sessions, `week ${w.index}`).toHaveLength(6);
      expect(w.km, `week ${w.index}`).toBeGreaterThan(0.95 * levelAt(130, 6, w.index));
    }
  });

  it('keeps the weeks near the staircase with 5 runs', () => {
    for (const [km, vdot] of [[140, 70], [125, 60]] as const) { // weeks 10–17 were 62–114 km, weeks 4–17 63–115 km
      const i = { ...f18t, runsPerWeek: 5 as const, currentKmPerWeek: km, vdot };
      const plan = generatePlan(i);
      expect(validatePlan(plan, i)).toEqual([]);
      for (const w of plan.weeks.slice(3, 15)) expect(w.km, `${km} km, week ${w.index}`).toBeGreaterThan(0.95 * km);
    }
  });

  it('splits T 40 into 4 × 10 min with 2 min rest (wk 9)', () => {
    const t = generatePlan(f18t).weeks[8]?.sessions.flatMap((s) => s.steps).find((x) => x.zone === 'T');
    expect(t).toMatchObject({ durationS: 600, repeat: 4, recoveryS: 120 });
  });

  it('runs I 15 as 5 × 3 min with jogs as long (wk 3 TIR 20-15-6, owner 2026-12-21)', () => {
    const steps = generatePlan(f18t).weeks[2]?.sessions.find((s) => s.kind === 'quality')?.steps ?? [];
    expect(steps.filter((x) => x.zone !== 'E').map((x) => [x.zone, x.durationS, x.repeat, x.recoveryS])).toEqual([
      ['T', 300, 4, 60], ['I', 180, 5, 180], ['R', 60, 6, 120],
    ]);
  });

  it('runs L 150 at 150 min', () => {
    const plan = generatePlan({ ...f18t, today: '2026-12-26' }); // a day more: the first day is never hard
    const cap = longRunKm({ goal: 'FM', fmPlan: 'final18Time', weekKm: plan.weeks[1]?.km ?? 0, eSlowSecPerKm: pacesForVdot(50).E.slow, longestRecentKm: 32 });
    expect(plan.weeks[1]?.sessions.find((s) => s.kind === 'long')?.steps).toEqual([{ zone: 'E', distanceM: cap * 1000 }]);
  });

  it('wk 4: MT on the long-run day, L 150 three days later, no hard days in a row', () => {
    const plan = generatePlan(f18t);
    expect(validatePlan(plan, f18t)).toEqual([]);
    const hard = plan.weeks[3]?.sessions.filter((s) => s.kind !== 'easy').map((s) => [s.date, s.kind]);
    expect(hard).toEqual([['2027-01-17', 'quality'], ['2027-01-20', 'long']]);
    const all = plan.weeks.flatMap((w) => w.sessions).filter((s) => s.kind !== 'easy');
    all.forEach((s, i) => i && expect(daysBetween(all[i - 1]?.date ?? '', s.date)).toBeGreaterThan(1));
  });

  it('marks wk 6 T 40 and wk 15 I 20 as race slots', () => {
    const slots = generatePlan(f18t).weeks.flatMap((w, i) => w.sessions.filter((s) => s.raceSlot).map(() => i + 1));
    expect(slots).toEqual([6, 15]);
  });

  // Review Focus 3
  it('stays valid at VDOT 30 and warns where an M run passes 29 km', () => {
    const i = { ...f18t, vdot: 30 };
    const plan = generatePlan(i);
    expect(validatePlan(plan, i)).toEqual([]);
    expect(plan.warnings ?? []).toEqual([]); // 80 min M at VDOT 30 ≈ 12 km: under the cap
  });

  it('flags mOverCap when an M run passes the book M limit (29 km / 110 min)', () => {
    const plan = generatePlan(f18t);
    expect(mOverCap(plan)).toBe(false);
    const wk = plan.weeks[0];
    const big = { ...plan, weeks: wk ? [{ ...wk, sessions: [{ date: wk.start, kind: 'quality' as const, steps: [{ zone: 'M' as const, distanceM: 30000 }] }] }] : [] };
    expect(mOverCap(big)).toBe(true);
  });

  it('gives a valid plan across a grid: runs 4–6 × km 40–160 × weeks 12, 18, 26 × long-run day Sat/Sun × race Sun/Wed', () => {
    const problems: string[] = [];
    let checked = 0;
    for (const runsPerWeek of [4, 5, 6] as const)
      for (const km of [40, 80, 130, 160])
        for (const weeks of [12, 18, 26])
          for (const longRunDay of [5, 6] as const)
            for (const raceDate of ['2027-05-02', '2027-04-28']) {
              const c: PlanInput = { ...f18t, runsPerWeek, currentKmPerWeek: km, longestRunKm: Math.min(km / 3, 32), raceDate, today: addDays(raceDate, -7 * weeks), longRunDay };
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
    expect(checked).toBeGreaterThan(100);
    expect(problems).toEqual([]);
  });
});
