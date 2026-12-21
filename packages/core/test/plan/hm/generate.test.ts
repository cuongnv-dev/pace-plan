import { describe, expect, it } from 'vitest';
import {
  addDays, checkMinimums, daysBetween, generatePlan, hmBlockKm, kmForMinutes, minEasyRunKm, pacesForVdot, raceCalendar, sessionKm, validatePlan, weekday, zoneKm,
  type Plan, type PlanInput, type Session, type Weekday,
} from '../../../src/index';

const base: PlanInput = {
  goal: 'HM', today: '2026-12-14', raceDate: '2027-05-30', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6,
  currentKmPerWeek: 50, longestRunKm: 15, vdot: 50,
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

describe('book order and weekdays', () => {
  const cases = [['2027-05-30', 6], ['2027-05-30', 5], ['2027-05-29', 5], ['2027-05-29', 6]] as const; // Sun, Sat races
  it.each(cases)('race %s, long-run day %i: EMT, TIR 4 days later, the last long run 7 days after EMT', (raceDate, longRunDay) => {
    const all = sessions(generatePlan({ ...base, raceDate, longRunDay, runsPerWeek: 6, currentKmPerWeek: 70, longestRunKm: 18 }));
    const emt = all.find((s) => s.kind === 'long' && s.steps.at(-1)?.zone === 'T');
    const tir = all.find((s) => s.kind === 'quality' && zoneKm(s, 'I') > 0 && zoneKm(s, 'R') > 0 && zoneKm(s, 'T') > 0);
    expect(daysBetween(emt?.date ?? '', tir?.date ?? '')).toBe(4);
    const last = all.find((s) => s.kind === 'long' && s.date > (tir?.date ?? ''));
    expect(daysBetween(emt?.date ?? '', last?.date ?? '')).toBe(7);
    expect(weekday(last?.date ?? '')).toBe(longRunDay);
  });

  it.each(['2027-05-29', '2027-05-30'])('race %s: weeks 22–24 on the weekdays of Table 13.3', (raceDate) => {
    const p = generatePlan({ ...base, raceDate, runsPerWeek: 6, currentKmPerWeek: 70, longestRunKm: 18 });
    const sat = weekday(raceDate) === 6 ? addDays(raceDate, -1) : raceDate; // Saturday of book week 24
    const kind = (d: number) => on(p, addDays(sat, -d))?.kind;
    expect([20, 17, 14, 10, 7, 4].map(kind)).toEqual(['long', 'quality', 'quality', 'quality', 'long', 'quality']);
  });

  it('prints the book amounts from a 48 km peak where the week has room', () => {
    const run = (i: Partial<PlanInput>) => {
      const input: PlanInput = { ...base, runsPerWeek: 5, longestRunKm: 8, ...i };
      const p = generatePlan(input);
      expect(validatePlan(p, input)).toEqual([]);
      return { p, emt: on(p, addDays(base.raceDate, -28)), raceT: on(p, addDays(base.raceDate, -5))?.steps[1]?.repeat };
    };
    const at47 = run({ currentKmPerWeek: 31 });
    const at48 = run({ currentKmPerWeek: 32 });
    expect([at47.p.peakKm, at48.p.peakKm]).toEqual([47, 48]);
    expect(at47.emt?.steps.map((s) => s.zone)).toEqual(['E', 'M']); // no room for T
    expect(at48.emt?.steps).toMatchObject([{ zone: 'E', distanceM: 8000 }, { zone: 'M', distanceM: 6500 }, { zone: 'T', durationS: 1200 }]);
    expect([at47.raceT, at48.raceT]).toEqual([2, 3]);
    expect(run({ currentKmPerWeek: 16 }).raceT).toBe(2); // peak 32 km
    // Few km for the pace: the week keeps today's sizes and its km.
    const fast = run({ vdot: 70, currentKmPerWeek: 50, longestRunKm: 15, goalTimeS: 4500 }).p;
    for (const w of fast.weeks.filter((x) => x.days === 7 && x !== fast.weeks.at(-1))) {
      expect(w.sessions.reduce((a, s) => a + sessionKm(s), 0), `week ${w.index}`).toBeLessThanOrEqual(w.km + 1e-6);
    }
  });

  it('timed jogs do not make a week too small for its printed amounts (owner 2026-12-21)', () => {
    const input: PlanInput = { ...base, today: '2026-12-21', raceDate: '2027-03-15', vdot: 58, currentKmPerWeek: 48, longestRunKm: 16 }; // 12 weeks, Monday race
    const p = generatePlan(input);
    expect(validatePlan(p, input)).toEqual([]);
    const t20 = Math.floor((1200 / pacesForVdot(58).T) * 1000) / 1000; // 5.3 km
    expect(zoneKm(on(p, '2027-02-11') as Session, 'T')).toBeCloseTo(t20);
    expect(zoneKm(on(p, '2027-02-14') as Session, 'T')).toBeCloseTo(t20); // the long run with M and T
  });

  // Three plan lengths, the same 49 km peak and 41 km week 23.
  it.each([[33, 24], [41, 18], [49, 13]])('a Sunday race at %i km, %i weeks, keeps week 23 as printed: its 45-min run is the one E run the week must hold', (currentKmPerWeek, n) => {
    const input: PlanInput = { ...base, today: addDays(base.raceDate, 1 - 7 * n), currentKmPerWeek, longestRunKm: 15 };
    const p = generatePlan(input);
    expect(p.peakKm).toBe(49);
    expect(validatePlan(p, input)).toEqual([]);
    const at = (d: number) => on(p, addDays(base.raceDate, -d))?.steps;
    expect(at(11)?.slice(1, -1)).toMatchObject([{ zone: 'T', durationS: 600, repeat: 2 }, { zone: 'T', durationS: 300, repeat: 2 }]);
    expect(at(8)).toEqual([{ zone: 'E', distanceM: 16000 }]); // 90 min
    expect(at(7)).toEqual([{ zone: 'E', distanceM: kmForMinutes(45, pacesForVdot(50).E.slow) * 1000 }]);
  });

  it('a week whose hard sessions are longer than its km gives up its earliest Q besides the long-run day (owner 2026-12-21)', () => {
    const input: PlanInput = { ...base, today: '2027-05-06', raceDate: '2027-09-05', goalTimeS: 3990, runsPerWeek: 6, longRunDay: 4, currentKmPerWeek: 40.9, longestRunKm: 35.9, vdot: 77.4 };
    const p = generatePlan(input);
    expect(validatePlan(p, input)).toEqual([]);
    const week = p.weeks.find((w) => w.index === 3);
    const hard = week?.sessions.filter(isHard) ?? [];
    expect(hard).toHaveLength(3); // four before
    expect(hard.reduce((a, s) => a + sessionKm(s), 0)).toBeLessThanOrEqual(week?.km ?? 0);
    expect(week?.sessions.length).toBeGreaterThan(3); // the freed km are E runs
  });

  // Both under the 48 km peak: the rule does not wait for the printed amounts.
  it.each([
    ['the Q of 04-12, the earliest, not the one of 04-18', { vdot: 46, runsPerWeek: 4, longRunDay: 2, today: '2027-01-25', raceDate: '2027-05-30' }, '2027-04-12', 34,
      [['2027-04-13', 'easy'], ['2027-04-14', 'long'], ['2027-04-18', 'quality']]],
    ['the Q of 04-22, not the long run with M and T of 04-18', { vdot: 77, runsPerWeek: 3, longRunDay: 6, today: '2027-01-24', raceDate: '2027-05-29' }, '2027-04-18', 32,
      [['2027-04-18', 'long'], ['2027-04-20', 'easy'], ['2027-04-22', 'easy']]],
  ] as const)('a week too small for its hard sessions gives up %s', (_, runner, start, km, days) => {
    const input: PlanInput = { ...base, ...runner, currentKmPerWeek: 28, longestRunKm: 14 };
    const p = generatePlan(input);
    expect(p.peakKm).toBeLessThan(48);
    const week = p.weeks.find((w) => w.start === start);
    expect(week?.km).toBe(km);
    expect(week?.sessions.map((s) => [s.date, s.kind])).toEqual(days);
  });

  it('no strides in the last 21 days, also when a Q becomes an E run (24, 28, 40 and 70 km)', () => {
    for (const raceDate of ['2027-05-29', '2027-05-30', '2027-06-02']) for (const currentKmPerWeek of [12, 24, 28, 40, 70]) for (const runsPerWeek of [3, 5, 7] as const) for (const longRunDay of [2, 6] as const) {
      const p = generatePlan({ ...base, raceDate, currentKmPerWeek, runsPerWeek, longRunDay, longestRunKm: 8 });
      const late = sessions(p).filter((s) => daysBetween(s.date, raceDate) < 21 && s.steps.some((st) => st.zone === 'R' && st.durationS));
      expect(late.map((s) => s.date), `${raceDate}, ${currentKmPerWeek} km, ${runsPerWeek} runs, day ${longRunDay}`).toEqual([]);
    }
  });

  it('the first long run is 25% of the week, whatever the longest recent run (owner 2026-12-21)', () => {
    const p = generatePlan({ ...base, currentKmPerWeek: 40, longestRunKm: 6 });
    const first = sessions(p).find((s) => s.kind === 'long');
    expect(first && sessionKm(first)).toBe(10);
  });

  it.each(['2027-05-29', '2027-05-30'])('race %s, 7 runs: every day of the tables is run, strides on the printed days', (raceDate) => {
    const input: PlanInput = { ...base, raceDate, runsPerWeek: 7, currentKmPerWeek: 70, longestRunKm: 18 };
    const p = generatePlan(input);
    expect(validatePlan(p, input)).toEqual([]);
    for (const w of p.weeks.filter((x) => x.days === 7 && x !== p.weeks.at(-1))) expect(w.sessions, `week ${w.index}`).toHaveLength(7);
    const sat24 = weekday(raceDate) === 6 ? addDays(raceDate, -1) : raceDate;
    const strides = (wk: number) => [0, 1, 2, 3, 4, 5, 6].map((o) => {
      const s = on(p, addDays(sat24, o - 6 - 7 * (24 - wk))); // Sunday of book week `wk` + o
      return s?.kind === 'easy' ? (s.steps[1]?.repeat ?? 0) : null;
    });
    expect(strides(19)).toEqual([null, 8, 0, 0, null, 6, 0]);
    expect(strides(20)).toEqual([null, 8, 0, 0, null, 6, 0]);
    expect(strides(21)).toEqual([null, 8, 0, 0, null, 0, 0]);
  });

  it('race on a Monday or Thursday, or a midweek long-run day: valid', () => {
    for (const raceDate of ['2027-05-24', '2027-05-27'])
      for (const longRunDay of [0, 2, 3, 6] as Weekday[])
        for (const runsPerWeek of [3, 4, 5, 6, 7] as const) {
          const input: PlanInput = { ...base, raceDate, longRunDay, runsPerWeek };
          const p = generatePlan(input);
          expect(validatePlan(p, input), `${raceDate} ${longRunDay} ${runsPerWeek}`).toEqual([]);
          for (const w of p.weeks.filter((x) => x.days === 7 && x !== p.weeks.at(-1))) expect(w.sessions.length).toBeGreaterThanOrEqual(3);
        }
  });
});

describe('generatePlan HM just above the block minimum', () => {
  it('a low-km runner never gets a full week of one run', () => {
    for (const raceDate of ['2027-04-03', '2027-04-04'])
      for (const longRunDay of [2, 5, 6] as Weekday[])
        for (const runsPerWeek of [3, 4, 5] as const)
          for (const vdot of [40, 50, 60])
            for (const extra of [0, 1, 2]) {
              const currentKmPerWeek = hmBlockKm(vdot) + extra;
              const input: PlanInput = { ...base, today: '2027-01-04', raceDate, longRunDay, runsPerWeek, vdot, currentKmPerWeek, longestRunKm: 8 };
              const p = generatePlan(input);
              const at = `${raceDate} day ${longRunDay} runs ${runsPerWeek} vdot ${vdot} km ${currentKmPerWeek}`;
              expect(validatePlan(p, input), at).toEqual([]);
              for (const w of p.weeks.slice(0, -1).filter((x) => x.days === 7)) expect(w.sessions.length, `${at} week ${w.index}`).toBeGreaterThanOrEqual(2);
            }
  });
});

describe('generatePlan HM (book chapter 13)', () => {
  it('gives a valid plan for every grid case', () => {
    let checked = 0;
    let unblocked = 0;
    for (const runsPerWeek of [3, 4, 5, 6, 7] as const)
      for (const n of [12, 16, 20, 24, 26])
        for (const currentKmPerWeek of [10, 30, 60, 90])
          for (const longRunDay of [0, 2, 5, 6] as Weekday[])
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
                // Strides 15 s (DANIELS p300: 10–15 s; owner 2026-12-14).
                for (const st of all.flatMap((x) => x.steps).filter((y) => y.zone === 'R' && y.durationS && !y.distanceM)) {
                  expect(st.durationS, `${label} strides`).toBe(15);
                }
                // Never three hard days in a row, and no Q in a week labelled Phase I.
                const hard = all.filter((s) => s.kind === 'quality' || s.kind === 'long').map((s) => s.date);
                expect(hard.filter((d) => hard.includes(addDays(d, 1)) && hard.includes(addDays(d, 2))), label).toEqual([]);
                expect(plan.weeks.filter((w) => w.phase === 'I' && w.sessions.some((s) => s.kind === 'quality')), label).toEqual([]);
                // No long run in the 6 days before the race.
                expect(all.filter((s) => s.kind === 'long' && daysBetween(s.date, input.raceDate) <= 6), label).toEqual([]);
                checked++;
              }
    expect(checked).toBe(2400);
    expect(unblocked).toBeGreaterThan(400);
  }, GRID_TIMEOUT_MS);

  describe('24 weeks, 5 runs, 50 km, Sunday race and long run, VDOT 50', () => {
    const plan = generatePlan(base);
    const week = (k: number) => plan.weeks.find((w) => w.index === k);

    it('week 7: L on Sunday, the R sets two days later, 1600 T + 4 × 200 R five days later', () => {
      const w7 = week(7);
      const long = w7?.sessions.find((s) => s.kind === 'long');
      expect(long && weekday(long.date)).toBe(6);
      const at = (o: number) => w7?.sessions.find((s) => (daysBetween(long?.date ?? '', s.date) + 7) % 7 === o);
      const r = at(2);
      const tr = at(5);
      expect(r?.steps.slice(1, 5)).toEqual([{ zone: 'R', distanceM: 200, repeat: 2, recoveryM: 200 }, { zone: 'E', distanceM: 400 }, { zone: 'R', distanceM: 400 }, { zone: 'E', distanceM: 200 }]);
      expect(tr?.steps.slice(1, -1)).toEqual([{ zone: 'T', distanceM: 1600, repeat: 1, recoveryS: 60, recovery: 'rest' }, { zone: 'R', distanceM: 200, repeat: 4, recoveryM: 200 }]);
    });

    it('week 13: H and T on consecutive days', () => {
      const q = week(13)?.sessions.filter((s) => s.kind === 'quality' && weekday(s.date) !== 6) ?? []; // Sunday: week 14's M
      expect(q).toHaveLength(2);
      expect(Math.abs(daysBetween(q[0]?.date ?? '', q[1]?.date ?? ''))).toBe(1);
    });

    it('week 22: the last long run on the Sunday 21 days before the race, ≤ 110 min at E slow', () => {
      const s = on(plan, addDays(base.raceDate, -21));
      expect(s?.kind).toBe('long');
      expect(((s ? sessionKm(s) : 99) * pacesForVdot(50).E.slow) / 60).toBeLessThanOrEqual(110);
    });

    it('no strides in the last 3 weeks', () => {
      const last3 = plan.weeks.filter((w) => w.index >= 22).flatMap((w) => w.sessions);
      expect(last3.filter((s) => s.steps.some((st) => st.durationS && st.zone === 'R'))).toEqual([]);
    });

    it('race week: 3 × 1600 m T with 2 min rest on Tuesday, sized by the peak week; E runs by the book minutes', () => {
      expect(on(plan, addDays(base.raceDate, -5))?.steps[1]).toEqual({ zone: 'T', distanceM: 1600, repeat: 3, recoveryS: 120, recovery: 'rest' });
      expect(week(24)?.sessions.map((s) => s.kind)).toEqual(['easy', 'quality', 'easy', 'easy', 'race']); // the first 45 min is the Sunday before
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

  it('before the first long run, an E run is at most the long run its week allows (owner 2026-12-19)', () => {
    // Saturday race, 12 weeks and a day: week 1 is book week 9, its Sunday an M day.
    const start = { ...base, raceDate: '2027-05-29', today: addDays('2027-05-29', -84) };
    const week1 = (i: Partial<PlanInput>) => {
      const plan = generatePlan({ ...start, ...i });
      expect(validatePlan(plan, { ...start, ...i })).toEqual([]);
      return plan.weeks.find((w) => w.index === 1)?.sessions ?? [];
    };
    const longest = (s: Session[]) => Math.max(...s.filter((x) => x.kind === 'easy').map(sessionKm));
    const big = week1({ currentKmPerWeek: 60, longestRunKm: 30, runsPerWeek: 3, vdot: 40 });
    expect(big.some((s) => s.kind === 'long')).toBe(false);
    expect(longest(big)).toBeLessThanOrEqual(15); // 25% of 60 km; was 30 km
    expect(longest(week1({ currentKmPerWeek: 40, longestRunKm: 18, runsPerWeek: 3, vdot: 40 }))).toBeLessThanOrEqual(10);
    expect(week1({ currentKmPerWeek: 30, longestRunKm: 5, runsPerWeek: 3, vdot: 46.3 }).length).toBeGreaterThan(1); // was one run
  });

  it('a short first week before the first long run keeps its runs, at the 30-min minimum', () => {
    const input: PlanInput = { ...base, today: '2026-12-16', raceDate: '2027-05-29', currentKmPerWeek: 30, longestRunKm: 10 };
    const plan = generatePlan(input);
    const week1 = plan.weeks[0];
    expect(week1).toMatchObject({ index: 1, days: 4 });
    expect(week1?.sessions.map(sessionKm)).toEqual([5.5, 5.5, 5.5]); // its long-run cap is only 4 km
    expect(validatePlan(plan, input)).toEqual([]);
  });

  it('race week: the book minutes, no cut to 60% of the peak (VDOT 70, 6 runs, 36 km; owner 2026-12-14)', () => {
    const input: PlanInput = { ...base, vdot: 70, runsPerWeek: 6, currentKmPerWeek: 36, longestRunKm: 12 };
    const rw = sessions(generatePlan(input)); // Sunday race: every run a day earlier, the book's weekdays
    const e = (d: number) => {
      const s = rw.find((x) => x.date === addDays(input.raceDate, -d));
      return s ? sessionKm(s) : 0;
    };
    expect([7, 6, 4, 3, 2].map(e)).toEqual([45, 45, 40, 30, 30].map((m) => kmForMinutes(m, pacesForVdot(70).E.slow)));
  });

  describe('weekly km as the book (p301–302; owner 2026-12-14)', () => {
    const km = (input: PlanInput) => {
      const plan = generatePlan(input);
      return (k: number) => plan.weeks.find((w) => w.index === k)?.km;
    };
    it('6 runs at 120 km: kept (no 110 km cut), no step above 80 km', () => {
      const at = km({ ...base, runsPerWeek: 6, currentKmPerWeek: 120, longestRunKm: 30 });
      expect([2, 6, 10, 14, 20].map(at)).toEqual([120, 120, 120, 120, 120]);
    });
    it('3 runs at 60 km: kept (no 45 km cut), +1.6 km a run every 4 weeks, no 10% limit', () => {
      const at = km({ ...base, runsPerWeek: 3, currentKmPerWeek: 60, longestRunKm: 18 });
      expect([2, 4, 5, 8, 9].map(at)).toEqual([60, 60, 64, 64, 68]);
    });
    it('5 runs at 30 km: +8 km every 4 weeks (10% would allow only 3)', () => {
      const at = km({ ...base, currentKmPerWeek: 30, longestRunKm: 10 });
      expect([4, 5, 9].map(at)).toEqual([30, 38, 46]);
    });
  });

  it('week 9: 5–6 km T + 4 × 200 R the day before week 10\'s long run, as the book (owner 2026-12-14); valid', () => {
    // Saturday race: weeks run Sunday to Saturday, so week 9's Saturday is the day before week 10's Sunday long run.
    const input: PlanInput = { ...base, raceDate: '2027-05-29', vdot: 52, runsPerWeek: 6, currentKmPerWeek: 80, longestRunKm: 22 };
    const plan = generatePlan(input);
    expect(validatePlan(plan, input)).toEqual([]);
    const sat = plan.weeks.find((w) => w.index === 9)?.sessions.find((s) => weekday(s.date) === 5);
    expect(sat?.kind).toBe('quality');
    expect(sat && zoneKm(sat, 'T') > 0 && zoneKm(sat, 'R') > 0).toBe(true);
  });

  it('strides on the days the book marks, 6 × 15 s; Monday 8 in Phase IV moves to the nearest E day (6 runs, VDOT 52, 80 km)', () => {
    const plan = generatePlan({ ...base, vdot: 52, runsPerWeek: 6, currentKmPerWeek: 80, longestRunKm: 22 });
    const st = (k: number) =>
      (plan.weeks.find((w) => w.index === k)?.sessions ?? [])
        .filter((s) => s.kind === 'easy' && s.steps.length === 2)
        .map((s) => [weekday(s.date), s.steps[1]?.repeat]);
    expect(st(7)).toEqual([[5, 6]]); // Saturday
    expect(st(8)).toEqual([]);
    expect(st(15)).toEqual([[1, 6], [4, 6]]); // Monday is the rest day: Tuesday; Friday
    expect(st(19)).toEqual([[1, 8], [4, 6]]);
    expect(st(21)).toEqual([[1, 8]]);
  });

  it('race week keeps the book minutes when 60% of the peak allows them (90 km, VDOT 50, 6 runs)', () => {
    const input: PlanInput = { ...base, runsPerWeek: 6, currentKmPerWeek: 90, longestRunKm: 22 };
    const rw = sessions(generatePlan(input)); // Sunday race: every run a day earlier, the book's weekdays
    const e = (d: number) => {
      const s = rw.find((x) => x.date === addDays(input.raceDate, -d));
      return s ? sessionKm(s) : 0;
    };
    expect([7, 6, 4, 3, 2].map(e)).toEqual([45, 45, 40, 30, 30].map((m) => kmForMinutes(m, pacesForVdot(50).E.slow)));
  });

  it('week 21: EMT 7 days and TIR 3 days before the last long run, for every long-run day (Table 13.3)', () => {
    for (const longRunDay of [0, 1, 2, 3, 4, 5, 6] as const) {
      const plan = generatePlan({ ...base, runsPerWeek: 6, currentKmPerWeek: 70, longestRunKm: 18, longRunDay });
      const l22 = sessions(plan).filter((s) => s.kind === 'long' && daysBetween(s.date, base.raceDate) >= 20).at(-1)?.date ?? '';
      expect(weekday(l22), `day ${longRunDay}`).toBe(longRunDay);
      expect(daysBetween(l22, base.raceDate), `day ${longRunDay}`).toBeLessThanOrEqual(26);
      const emt = on(plan, addDays(l22, -7));
      const tir = on(plan, addDays(l22, -3));
      expect(emt && zoneKm(emt, 'M') > 0 && zoneKm(emt, 'T') > 0, `day ${longRunDay} EMT`).toBe(true);
      expect(tir && zoneKm(tir, 'I') > 0 && zoneKm(tir, 'R') > 0, `day ${longRunDay} TIR`).toBe(true);
    }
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
    const plan = generatePlan({ ...base, runsPerWeek: 3 });
    for (const w of plan.weeks.filter((x) => x.index >= 7 && x.index <= 21)) {
      const q = w.sessions.filter((s) => s.kind === 'quality' && weekday(s.date) !== base.longRunDay);
      expect(q.length, `week ${w.index}`).toBeLessThanOrEqual(1);
      expect(w.sessions.length, `week ${w.index}`).toBeLessThanOrEqual(3);
    }
    const w13 = plan.weeks.find((w) => w.index === 13)?.sessions.filter((s) => s.kind === 'quality') ?? [];
    expect(w13.map((s) => zoneKm(s, 'T') > 0)).toEqual([true]);
  });

  it('10 km/week, 3 runs: every Q keeps ≥ 1.6 km of T (a book T + R cell); valid', () => {
    const input: PlanInput = { ...base, currentKmPerWeek: 10, longestRunKm: 5, runsPerWeek: 3 };
    const plan = generatePlan(input);
    expect(validatePlan(plan, input)).toEqual([]);
    for (const s of sessions(plan).filter((x) => x.kind === 'quality')) {
      expect(zoneKm(s, 'T'), s.date).toBeGreaterThanOrEqual(1.6);
    }
  });
});
