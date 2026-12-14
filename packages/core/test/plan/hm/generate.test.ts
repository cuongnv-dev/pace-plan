import { describe, expect, it } from 'vitest';
import {
  addDays, checkMinimums, daysBetween, generatePlan, minEasyRunKm, pacesForVdot, raceCalendar, sessionKm, validatePlan, weekday, zoneKm,
  type Plan, type PlanInput, type Session, type Weekday,
} from '../../../src/index';

const base: PlanInput = {
  goal: 'HM', today: '2026-12-14', raceDate: '2027-05-30', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6,
  currentKmPerWeek: 50, longestRunKm: 15, canRun5k: true, vdot: 50,
};
const sessions = (p: Plan) => p.weeks.flatMap((w) => w.sessions);
const on = (p: Plan, date: string) => sessions(p).find((s) => s.date === date);
const isHard = (s: Session) => s.kind !== 'easy';
const GRID_TIMEOUT_MS = 60_000;

describe('raceCalendar', () => {
  it('ends every week on the race weekday, the last on race day', () => {
    const cal = raceCalendar('2026-12-14', '2027-05-30'); // 168 days: 24 weeks
    expect(cal.week0).toBeNull();
    expect(cal.weeks).toHaveLength(24);
    expect(cal.weeks.at(-1)).toEqual({ index: 24, start: '2027-05-24', days: 7 });
    for (const w of cal.weeks) expect(weekday(addDays(w.start, w.days - 1))).toBe(weekday('2027-05-30'));
  });

  it('makes leftover days a week 0 (< 4 days) or a partial week 1', () => {
    expect(raceCalendar('2026-12-12', '2027-05-30').week0).toEqual({ start: '2026-12-12', days: 2 });
    const partial = raceCalendar('2026-12-10', '2027-05-30');
    expect(partial.week0).toBeNull();
    expect(partial.weeks[0]).toEqual({ index: 1, start: '2026-12-10', days: 4 });
  });
});

describe('generatePlan HM (book chapter 13)', () => {
  it('gives a valid plan for every grid case', () => {
    let checked = 0;
    let unblocked = 0;
    for (const runsPerWeek of [3, 4, 5, 6] as const)
      for (const n of [12, 16, 20, 24, 26])
        for (const currentKmPerWeek of [10, 30, 60, 90])
          for (const longRunDay of [5, 6] as Weekday[])
            for (const today of ['2026-12-14', '2026-12-17', '2026-12-20']) // Mon, Thu, Sun
              for (const vdot of [30, 70]) {
                const input: PlanInput = {
                  ...base, today, runsPerWeek, longRunDay, currentKmPerWeek, vdot,
                  raceDate: addDays(today, 7 * n), longestRunKm: Math.max(5, Math.round(currentKmPerWeek * 0.3)),
                };
                const label = `runs=${runsPerWeek} n=${n} km=${currentKmPerWeek} long=${longRunDay} today=${today} vdot=${vdot}`;
                const plan = generatePlan(input);
                expect(validatePlan(plan, input), label).toEqual([]);
                const all = sessions(plan);
                expect(new Set(all.map((s) => s.date)).size, label).toBe(all.length);
                expect(all.at(-1), label).toMatchObject({ date: input.raceDate, kind: 'race' });
                expect(all.every((s) => s.date >= today), label).toBe(true);
                const minE = minEasyRunKm(pacesForVdot(vdot).E.slow);
                for (const s of all.filter((x) => x.kind === 'easy')) {
                  expect(sessionKm(s), `${label} ${s.date} E ≥ 30 min`).toBeGreaterThanOrEqual(minE - 1e-6);
                  expect(s.steps.map((st) => st.zone).join(), `${label} ${s.date}`).toMatch(/^E(,R)?$/);
                }
                // Above the HM block (owner 2026-12-14, option c), every full week before the race keeps its runs.
                if (!checkMinimums(input, null).block.length) {
                  for (const w of plan.weeks.filter((x) => x.days === 7 && x.index > 0 && x.index < n)) {
                    expect(w.sessions.length, `${label} week ${w.index} runs`).toBeGreaterThanOrEqual(Math.min(3, runsPerWeek));
                  }
                  unblocked++;
                }
                // No long run in the 6 days before the race.
                expect(all.filter((s) => s.kind === 'long' && daysBetween(s.date, input.raceDate) <= 6), label).toEqual([]);
                checked++;
              }
    expect(checked).toBe(960);
    expect(unblocked).toBeGreaterThan(400);
  }, GRID_TIMEOUT_MS);

  describe('24 weeks, 5 runs, 50 km, Sunday race and long run, VDOT 50', () => {
    const plan = generatePlan(base);
    const week = (k: number) => plan.weeks.find((w) => w.index === k);

    it('week 7: L on Sunday, R two days later; five days later TR, here E + strides (T ½ cap 2.75 km < 3)', () => {
      const w7 = week(7);
      const long = w7?.sessions.find((s) => s.kind === 'long');
      expect(long && weekday(long.date)).toBe(6);
      const at = (o: number) => w7?.sessions.find((s) => (daysBetween(long?.date ?? '', s.date) + 7) % 7 === o);
      const r = at(2);
      expect(r?.kind).toBe('quality');
      expect(r && zoneKm(r, 'R')).toBeGreaterThan(0);
      expect(at(5)?.steps.at(-1)).toMatchObject({ zone: 'R', durationS: 20, repeat: 6 });
      const tr = generatePlan({ ...base, currentKmPerWeek: 80, longestRunKm: 20 }).weeks.find((w) => w.index === 7);
      const trLong = tr?.sessions.find((s) => s.kind === 'long');
      const trQ = tr?.sessions.find((s) => s.kind === 'quality' && (daysBetween(trLong?.date ?? '', s.date) + 7) % 7 === 5);
      expect(trQ && zoneKm(trQ, 'T') > 0 && zoneKm(trQ, 'R') > 0).toBe(true);
    });

    it('week 13: H and T on consecutive days', () => {
      const q = week(13)?.sessions.filter((s) => s.kind === 'quality') ?? [];
      expect(q).toHaveLength(2);
      expect(Math.abs(daysBetween(q[0]?.date ?? '', q[1]?.date ?? ''))).toBe(1);
    });

    it('week 22: the last long run 20 days before the race, ≤ 110 min at E slow', () => {
      const s = on(plan, addDays(base.raceDate, -20));
      expect(s?.kind).toBe('long');
      expect(((s ? sessionKm(s) : 99) * pacesForVdot(50).E.slow) / 60).toBeLessThanOrEqual(110);
    });

    it('no strides in the last 3 weeks', () => {
      const last3 = plan.weeks.filter((w) => w.index >= 22).flatMap((w) => w.sessions);
      expect(last3.filter((s) => s.steps.some((st) => st.durationS && st.zone === 'R'))).toEqual([]);
    });

    it('race week: T 1600 m reps with 2 min rest 4 days before (2 here: 10% of the week), E runs by the book minutes', () => {
      expect(on(plan, addDays(base.raceDate, -4))?.steps[1]).toEqual({ zone: 'T', distanceM: 1600, repeat: 2, recoveryS: 120 });
      expect(week(24)?.sessions.map((s) => s.kind)).toEqual(['easy', 'easy', 'quality', 'easy', 'easy', 'race']);
    });

    it('holds the peak through Phase III and weeks 19–22, then 85% in week 23', () => {
      const km = plan.weeks.map((w) => w.km);
      expect(km.slice(12, 22).every((k) => k === plan.peakKm)).toBe(true);
      expect(km[22]).toBe(Math.floor(0.85 * plan.peakKm));
    });
  });

  it('keeps every run of the first weeks at the shortest unblocked longest run (VDOT 70)', () => {
    const input: PlanInput = { ...base, vdot: 70, currentKmPerWeek: 36, longestRunKm: 7 };
    expect(checkMinimums(input, null).block).toEqual([]);
    const plan = generatePlan(input);
    for (const w of plan.weeks.slice(0, 6)) expect(w.sessions.length, `week ${w.index}`).toBeGreaterThanOrEqual(3);
  });

  it('Saturday race with Saturday long run: valid, no long run in the 6 days before the race', () => {
    const input: PlanInput = { ...base, raceDate: '2027-05-29', longRunDay: 5 };
    const plan = generatePlan(input);
    expect(validatePlan(plan, input)).toEqual([]);
    const hard = sessions(plan).filter(isHard);
    for (let i = 1; i < hard.length; i++) {
      const a = hard[i - 1];
      const b = hard[i];
      if (a?.kind === 'long' && b?.kind === 'long') expect(daysBetween(a.date, b.date)).toBeGreaterThan(1);
    }
  });

  it('4 runs, Phase III: the two Q besides the long-run day are not on consecutive days', () => {
    const plan = generatePlan({ ...base, runsPerWeek: 4 });
    for (const w of plan.weeks.filter((x) => x.phase === 'III')) {
      const q = w.sessions.filter((s) => s.kind === 'quality' && weekday(s.date) !== base.longRunDay);
      expect(q).toHaveLength(2);
      expect(Math.abs(daysBetween(q[0]?.date ?? '', q[1]?.date ?? '')), `week ${w.index}`).toBeGreaterThan(1);
      expect(w.sessions.filter((s) => s.kind !== 'race')).toHaveLength(4);
    }
  });

  it('3 runs: at most one Q besides the long-run day (the T-type code), 3 runs a week', () => {
    // 3 runs cap the peak at 45 km, so combos fall back to E + strides; plain T (week 13) stays.
    const plan = generatePlan({ ...base, runsPerWeek: 3 });
    for (const w of plan.weeks.filter((x) => x.index >= 7 && x.index <= 21)) {
      const q = w.sessions.filter((s) => s.kind === 'quality' && weekday(s.date) !== base.longRunDay);
      expect(q.length, `week ${w.index}`).toBeLessThanOrEqual(1);
      expect(w.sessions.length, `week ${w.index}`).toBeLessThanOrEqual(3);
    }
    const w13 = plan.weeks.find((w) => w.index === 13)?.sessions.filter((s) => s.kind === 'quality') ?? [];
    expect(w13.map((s) => zoneKm(s, 'T') > 0)).toEqual([true]);
  });

  it('10 km/week, 3 runs: every Q becomes E + strides or a plain long run; valid', () => {
    const input: PlanInput = { ...base, currentKmPerWeek: 10, longestRunKm: 5, runsPerWeek: 3 };
    const plan = generatePlan(input);
    expect(validatePlan(plan, input)).toEqual([]);
    expect(sessions(plan).filter((s) => s.kind === 'quality')).toEqual([]);
  });
});
