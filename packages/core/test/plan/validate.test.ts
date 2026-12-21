import { describe, expect, it } from 'vitest';
import {
  addDays, easyRun, generatePlan, minEasyRunKm, pacesForVdot, qualitySession, sessionKm, validatePlan,
  type Plan, type PlanInput, type Session, type SessionKind, type Step, type Week, type Weekday,
} from '../../src/index';

const START = '2027-01-04'; // Monday
const input: PlanInput = {
  goal: 'HM', today: START, raceDate: '2027-04-04', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6,
  currentKmPerWeek: 40, longestRunKm: 12, vdot: 45,
};

type Day = [offset: number, kind: SessionKind, steps: Step[]];
const P = pacesForVdot(45);
const I2 = qualitySession('I', 2.4, P); // 2 × 1000 m
// Clean week: Tue I, Wed E, Thu E, Sat E, Sun long.
const CLEAN: Day[] = [
  [1, 'quality', I2],
  [2, 'easy', easyRun(8, false)],
  [3, 'easy', easyRun(8, false)],
  [5, 'easy', easyRun(6, true)],
  [6, 'long', easyRun(9, false)],
];
const week = (i: number, km: number, days: Day[] = CLEAN): Week => {
  const start = addDays(START, i * 7);
  const sessions: Session[] = days.map(([o, kind, steps]) => ({ date: addDays(start, o), kind, steps }));
  return { index: i + 1, phase: 'III', start, days: 7, km, recovery: false, taper: false, sessions };
};
const plan = (weeks: Week[], goal: Plan['goal'] = 'HM'): Plan => ({ goal, raceDate: input.raceDate, weeks, peakKm: 44, maxLongRunKm: 9 });
const rules = (p: Plan) => validatePlan(p, input).map((v) => v.rule);
/** `sessionsOverWeek` of an FM week that is book week 2: race and long runs on Mondays, race week after it. */
const tooBig = (weeks: Week[], fmPlan: Plan['fmPlan'] = '2Q') =>
  validatePlan({ ...plan([...weeks, week(1, 40, [])], 'FM'), raceDate: addDays(START, 14), fmPlan }, { ...input, longRunDay: 0 }).map((v) => v.rule).filter((r) => r === 'sessionsOverWeek');

describe('validatePlan', () => {
  it('accepts a clean hand-made plan', () => {
    expect(validatePlan(plan([week(0, 40), week(1, 40), week(2, 38), week(3, 44)]), input)).toEqual([]); // HM long run ≤ 25%
  });

  it('allows one session per day', () => {
    expect(rules(plan([week(0, 44, [...CLEAN, [2, 'easy', easyRun(5, false)]])]))).toEqual(['oneSessionPerDay']);
  });

  it('has no 10% rule (owner 2026-12-14: Daniels does not use it)', () => {
    expect(validatePlan(plan([week(0, 40), week(1, 56)]), input)).toEqual([]);
  });

  it('limits the fast km of a session (I 9 km in a 100 km week > 8 km)', () => {
    const days: Day[] = [[1, 'quality', qualitySession('I', 9, P)], ...CLEAN.slice(1)];
    expect(rules(plan([week(0, 100, days)]))).toEqual(['qualityLimit']);
  });

  it('allows at most 2 Q a week for FM', () => {
    const days: Day[] = [[0, 'quality', I2], [1, 'easy', easyRun(8, false)], [2, 'quality', I2], [3, 'easy', easyRun(8, false)], [4, 'quality', I2], [5, 'easy', easyRun(6, false)], [6, 'long', easyRun(9, false)]];
    expect(rules(plan([week(0, 50, days)], 'FM'))).toEqual(['qualityPerWeek']);
  });

  it('allows 3 Q a week for HM (2 with 3 runs), the M long-run day counting (DANIELS Ch.13)', () => {
    const m: Day = [6, 'long', [{ zone: 'E', distanceM: 3000 }, { zone: 'M', distanceM: 6000 }]];
    const three: Day[] = [[0, 'quality', I2], [2, 'quality', I2], [4, 'quality', I2], [6, 'long', easyRun(9, false)]];
    expect(rules(plan([week(0, 40, three)]))).toEqual([]);
    expect(rules(plan([week(0, 40, [...three.slice(0, 3), m])]))).toEqual(['qualityPerWeek']);
    expect(validatePlan(plan([week(0, 40, three)]), { ...input, runsPerWeek: 3 }).map((v) => v.rule)).toEqual(['qualityPerWeek']);
  });

  it('keeps an E or rest day between a Q and the long run', () => {
    const days: Day[] = [[1, 'easy', easyRun(8, false)], [2, 'easy', easyRun(8, false)], [3, 'easy', easyRun(6, false)], [5, 'long', easyRun(9, false)], [6, 'quality', I2]];
    expect(rules(plan([week(0, 40, days)], 'FM'))).toEqual(['qSpacing']);
    // HM: the book puts Q on consecutive days (Phase III), so no spacing rule.
    expect(rules(plan([week(0, 40, days)]))).toEqual([]);
  });

  it('asks a Q 2–3 days from the long run in FM only: HM weeks 9–10 put R on Wednesday, T + R on Saturday, L on Sunday', () => {
    const r400 = qualitySession('R', 2, P);
    const days: Day[] = [[0, 'easy', easyRun(6, false)], [2, 'quality', r400], [5, 'quality', r400], [6, 'long', easyRun(9, false)]];
    expect(rules(plan([week(0, 40, days)]))).toEqual([]);
    expect(rules(plan([week(0, 40, days)], 'FM'))).toContain('q2Spacing');
  });

  it('lets only the 5-week cycle hold T and R/I on consecutive days and 3 Q a week (book Table 14.5)', () => {
    const mLong: Day = [0, 'long', [{ zone: 'E', distanceM: 3000 }, { zone: 'M', distanceM: 6000 }]];
    const days: Day[] = [mLong, [1, 'easy', easyRun(8, false)], [3, 'quality', qualitySession('T', 4, P)], [4, 'quality', I2], [5, 'easy', easyRun(6, false)]];
    expect(rules(plan([week(0, 40, days)], 'FM')).sort()).toEqual(['qSpacing', 'qualityPerWeek']);
    expect(rules({ ...plan([week(0, 40, days)], 'FM'), fmPlan: '2Q' }).sort()).toEqual(['qSpacing', 'qualityPerWeek']);
    expect(rules({ ...plan([week(0, 40, days)], 'FM'), fmPlan: 'cycle5' })).toEqual([]);
  });

  it('holds Basic long runs to 110% of the longest recent run, without the share or time caps (owner 2026-12-15)', () => {
    // input longest run 12 km: 13 km fits, 14 km does not; 13 km is over 30% of a 40 km week (other FM plans).
    const at = (km: number): Day[] => [[6, 'long', easyRun(km, false)]];
    expect(rules({ ...plan([week(0, 40, at(13))], 'FM'), fmPlan: 'basic' })).toEqual([]);
    expect(rules({ ...plan([week(0, 40, at(14))], 'FM'), fmPlan: 'basic' })).toEqual(['longRunCap']);
  });

  it('forbids R or I the day before the long run in FM (also a spacing break); HM follows the book (week 9)', () => {
    const days: Day[] = [[1, 'easy', easyRun(8, false)], [2, 'easy', easyRun(8, false)], [3, 'easy', easyRun(6, false)], [5, 'quality', I2], [6, 'long', easyRun(9, false)]];
    expect(rules(plan([week(0, 40, days)], 'FM')).sort()).toEqual(['noRIBeforeLong', 'qSpacing']);
    expect(rules(plan([week(0, 40, days)]))).toEqual([]);
  });

  it('has no ≥ 80% easy rule (owner 2026-12-14: not in the book)', () => {
    const days: Day[] = [[1, 'quality', qualitySession('I', 3.2, P)], [3, 'quality', qualitySession('T', 4, P)]];
    expect(rules(plan([week(0, 40, days)]))).toEqual([]);
  });

  it('limits continuous T to 20 min (DANIELS Fig 4.1)', () => {
    const t = (min: number): Step[] => [{ zone: 'T', distanceM: Math.round(((min * 60) / P.T) * 1000) }];
    expect(rules(plan([week(0, 100, [[1, 'quality', t(20)], ...CLEAN.slice(1)])]))).toEqual([]);
    expect(rules(plan([week(0, 100, [[1, 'quality', t(25)], ...CLEAN.slice(1)])]))).toEqual(['qualityLimit']);
  });

  it('lets an HM plan from a 48 km peak run the printed amounts over the limits (owner 2026-12-21)', () => {
    const secs = (zone: 'T' | 'M' | 'I', s: number): Step => ({ zone, durationS: s, distanceM: Math.floor((s / P[zone]) * 1000) });
    const t40: Day = [1, 'quality', [{ ...secs('T', 600), repeat: 4 }]];
    const at = (peakKm: number, days: Day[]) => rules({ ...plan([week(0, 50, days)]), peakKm });
    expect(at(48, [t40])).toEqual([]);
    expect(at(47, [t40])).toEqual(['qualityLimit']);
    expect(at(48, [[1, 'quality', [{ ...secs('T', 600), repeat: 5 }]]])).toEqual(['qualityLimit']);
    expect(at(48, [[1, 'quality', [secs('M', 3600)]]])).toEqual([]);
    expect(at(48, [[1, 'quality', [{ ...secs('I', 180), repeat: 3 }]]])).toEqual([]);
    expect(at(48, [[1, 'quality', [{ zone: 'T', distanceM: 5000 }]]])).toEqual([]); // 23 min
    const mLong: Day = [6, 'long', [{ zone: 'E', distanceM: 8000 }, { zone: 'M', distanceM: 6000 }]];
    expect(at(48, [mLong])).toEqual([]);
    expect(at(47, [mLong])).toEqual(['longRunCap']);
    expect(at(48, [[2, 'quality', [{ zone: 'E', distanceM: 40000 }, secs('T', 600)]], [6, 'long', easyRun(12, false)]])).toEqual(['sessionsOverWeek']);
  });

  it('lets the FM plans with printed T blocks run them over 20 min; the 5-week cycle only in its last 3 weeks (owner 2026-12-20)', () => {
    const t25: Day[] = [[1, 'quality', [{ zone: 'T', distanceM: Math.round((1500 / P.T) * 1000) }]], ...CLEAN.slice(1)];
    const four = [0, 1, 2, 3].map((i) => week(i, 100, t25));
    const weeksOver = (fmPlan: Plan['fmPlan']) => validatePlan({ ...plan(four, 'FM'), raceDate: addDays(START, 27), fmPlan }, input).map((v) => [v.week, v.rule]);
    for (const id of ['2Q', 'cycle4', 'final18', 'final12'] as const) expect(weeksOver(id)).toEqual([]);
    expect(weeksOver('cycle5')).toEqual([[1, 'qualityLimit']]);
    for (const id of ['basic', 'final18Time'] as const) expect(weeksOver(id)).toHaveLength(4);
  });

  it('finds a full week shorter than its printed Q and long sessions; first days and the race week are not checked (owner 2026-12-20)', () => {
    const big: Day[] = [[0, 'long', easyRun(26, false)], [3, 'quality', [{ zone: 'E', distanceM: 5000 }, { zone: 'T', distanceM: 10000 }]]];
    const check = (w: Week, fmPlan: Plan['fmPlan'] = '2Q') => tooBig([w], fmPlan);
    expect(check(week(0, 40, big))).toEqual(['sessionsOverWeek']);
    expect(check(week(0, 41, big))).toEqual([]);
    expect(check({ ...week(0, 20, big), days: 4 })).toEqual([]);
    expect(check(week(0, 40, [...big, [5, 'race', [{ zone: 'M', distanceM: 42195 }]]]))).toEqual([]);
    expect(check(week(0, 40, big), 'basic')).toEqual([]);
  });

  it('FM: that check counts the sessions of a book week, also when the calendar cuts it; an E run must still fit (owner 2026-12-21)', () => {
    // Long run on Saturday, race on Monday: a calendar week holds the Q2 of one book week and the Q1 of the next.
    const t15 = (km: number): Step[] => [{ zone: 'E', distanceM: (km - 10) * 1000 }, { zone: 'T', distanceM: 10000 }];
    const weeks = (q2Km: number, extra: Day[] = []) => [week(0, 60, [[5, 'long', easyRun(23, false)]]), week(1, 37, [[1, 'quality', t15(q2Km)], ...extra, [5, 'long', easyRun(23, false)]]), week(2, 60, [[1, 'quality', t15(14)]]), week(3, 60, [])];
    const found = (list: Week[]) => validatePlan({ ...plan(list, 'FM'), raceDate: addDays(START, 28), fmPlan: '2Q' }, { ...input, longRunDay: 5, longestRunKm: 23 }).map((v) => [v.week, v.rule]);
    expect(found(weeks(14))).toEqual([]); // 23 + 14 km in the book week of 37 km
    expect(found(weeks(15))).toEqual([[2, 'sessionsOverWeek']]);
    expect(found(weeks(14, [[3, 'easy', easyRun(6, false)]]))).toEqual([[2, 'weekOverKm']]);
  });

  it('FM: a recovery week may end with the next Q1, and holds no other Q (owner 2026-12-21)', () => {
    const recovery = (o: number, longRunDay: Weekday) =>
      validatePlan({ ...plan([{ ...week(0, 80, [[o, 'quality', [{ zone: 'T', distanceM: 5000 }]]]), recovery: true }], 'FM'), fmPlan: 'cycle4' }, { ...input, longRunDay }).map((v) => v.rule);
    expect(recovery(5, 5)).toEqual([]);
    expect(recovery(2, 5)).toEqual(['qualityPerWeek']);
    expect(recovery(0, 0)).toEqual(['qualityPerWeek']);
  });

  it('that check leaves out the timed jogs and the jog after the last rep, so no runner loses a plan by them (owner 2026-12-21)', () => {
    const jogs: Step = { zone: 'I', distanceM: 1000, repeat: 5, recoveryS: 180, recoveryM: 500, recovery: 'jog' };
    const reps: Step = { zone: 'R', distanceM: 200, repeat: 4, recoveryM: 200 };
    const over = (km: number, steps: Step[]) =>
      tooBig([week(0, km, [[0, 'long', easyRun(26, false)], [3, 'quality', steps]])]);
    expect(over(33, [...easyRun(2, false), jogs])).toEqual([]); // 33 km, and 2 km of jogs
    expect(over(32, [...easyRun(2, false), jogs])).toEqual(['sessionsOverWeek']);
    expect(over(31, [reps, { zone: 'T', distanceM: 3600 }])).toEqual([]); // 26 + 1.4 + 3.6 km, and 0.2 km after the last rep
  });

  it('allows M up to 30% of a week under 64 km, and 20% from 64 km (DANIELS p354)', () => {
    const m = (km: number): Day => [3, 'quality', [{ zone: 'M', distanceM: km * 1000 }]];
    const days = (km: number): Day[] => [CLEAN[1] as Day, m(km), CLEAN[3] as Day, CLEAN[4] as Day];
    expect(rules(plan([week(0, 50, days(15))]))).toEqual([]);
    expect(rules(plan([week(0, 80, days(16))]))).toEqual([]);
    expect(rules(plan([week(0, 80, days(17))]))).toEqual(['qualityLimit']);
  });

  it('caps the long run (110% of the longest run in the last 6 weeks)', () => {
    const days: Day[] = [...CLEAN.slice(0, 4), [6, 'long', easyRun(14, false)]];
    expect(rules(plan([week(0, 60, days)], 'FM'))).toEqual(['longRunCap']);
    expect(rules(plan([week(0, 60, days)]))).toEqual([]); // HM: 25% of the week, no 110% rule (owner 2026-12-21)
  });

  it('allows FM 2 Q a week whatever the runs/week, none in a base week (book 2Q)', () => {
    const twoQ: Day[] = [...CLEAN.slice(0, 2), [3, 'quality', qualitySession('T', 4, P)], ...CLEAN.slice(3)];
    expect(validatePlan(plan([week(0, 40, twoQ)], 'FM'), { ...input, runsPerWeek: 3 })).toEqual([]);
    const baseWeek: Week = { ...week(0, 40, twoQ), phase: 'I' };
    expect(validatePlan(plan([baseWeek], 'FM'), input)).toEqual([{ week: 1, rule: 'qualityPerWeek' }]);
  });

  it('checks each week against its own training VDOT (FM book blocks)', () => {
    // T 4 km at VDOT 45 pace is within 20 min; at VDOT 30 the same 4 km is a continuous T over 20 min.
    const t: Day[] = [[1, 'quality', [{ zone: 'T', distanceM: 4000 }]], ...CLEAN.slice(1)];
    expect(validatePlan(plan([week(0, 100, t)], 'FM'), input)).toEqual([]);
    expect(validatePlan(plan([{ ...week(0, 100, t), vdot: 30 }], 'FM'), input)).toEqual([{ week: 1, date: '2027-01-05', rule: 'qualityLimit' }]);
  });

  it('puts one of two Qs 2–3 days from a long run (FM)', () => {
    const far: Day[] = [[0, 'quality', I2], [2, 'quality', qualitySession('T', 4, P)], [4, 'easy', easyRun(8, false)], [5, 'easy', easyRun(6, false)], [6, 'long', easyRun(9, false)]];
    expect(validatePlan(plan([week(0, 40, far)], 'FM'), input)).toEqual([{ week: 1, rule: 'q2Spacing' }]);
  });

  it('finds a full week whose sessions are longer than its km by more than 1 km (B17)', () => {
    const sum = CLEAN.reduce((a, [, kind, steps]) => a + sessionKm({ date: START, kind, steps }), 0);
    expect(rules(plan([week(0, sum - 0.9)]))).toEqual([]);
    expect(rules(plan([week(0, sum - 1.1)]))).toEqual(['weekOverKm']);
    expect(rules(plan([{ ...week(0, sum - 5), days: 6 }]))).not.toContain('weekOverKm'); // a partial week
    for (const id of ['basic', 'final18Time'] as const) expect(rules({ ...plan([week(0, sum - 5)], 'FM'), fmPlan: id })).not.toContain('weekOverKm');
  });

  it('leaves the timed jogs out of that sum where printed sessions decide the week', () => {
    const jogs: Step[] = [{ zone: 'I', distanceM: 1000, repeat: 5, recoveryS: 180, recoveryM: 500, recovery: 'jog' }];
    const days: Day[] = [[2, 'quality', jogs], [4, 'easy', easyRun(8, false)], [6, 'long', easyRun(12, false)]];
    const p = plan([week(0, 25, days)], 'FM'); // 25 km, and 2 km of jogs
    expect(rules({ ...p, fmPlan: '2Q' })).toEqual([]);
    expect(rules({ ...p, fmPlan: 'cycle5', weeks: [...p.weeks, week(1, 44), week(2, 44), week(3, 44)] })).toContain('weekOverKm');
  });

  it('accepts the 5-week cycle weeks whose hard sessions alone pass the km: no rule says what gives way (VDOT 80, 32 km)', () => {
    const i: PlanInput = { ...input, goal: 'FM', fmPlan: 'cycle5', today: '2026-12-21', raceDate: '2027-06-20', goalTimeS: 14000, runsPerWeek: 4, currentKmPerWeek: 32, longestRunKm: 19, vdot: 80 };
    const p = generatePlan(i);
    expect(p.weeks.some((w) => w.days === 7 && w.sessions.reduce((a, s) => a + sessionKm(s), 0) > w.km + 1)).toBe(true);
    expect(validatePlan(p, i)).toEqual([]);
  });

  it('finds an E run under 30 min at the slow E pace; a run with walks is the book\'s (B17)', () => {
    const min = minEasyRunKm(P.E.slow);
    const at = (steps: Step[]) => rules(plan([week(0, 40, [[2, 'easy', steps], ...CLEAN.slice(2)])]));
    expect(at(easyRun(min, true))).toEqual([]);
    expect(at(easyRun(min - 0.5, true))).toEqual(['easyTooShort']);
    expect(at([{ zone: 'E', durationS: 60, distanceM: 150, repeat: 15, recoveryS: 60, recoveryM: 100, recovery: 'walk' }])).toEqual([]);
  });

  it('holds E runs to the long run allowed in a week without one (B17)', () => {
    const at = (km: number, goal: Plan['goal'] = 'HM') => rules(plan([week(0, 40, [[2, 'easy', easyRun(km, false)]])], goal));
    expect(at(10)).toEqual([]); // HM: 25% of 40 km
    expect(at(10.5)).toEqual(['easyLongerThanLong']);
    expect(at(12, 'FM')).toEqual([]); // FM: the last long run, before the first one the runner's longest run
    expect(at(12.5, 'FM')).toEqual(['easyLongerThanLong']);
    const after = plan([week(0, 40), week(1, 40, [[2, 'easy', easyRun(9.5, false)]])], 'FM'); // the week before holds a 9 km long run
    expect(rules(after)).toEqual(['easyLongerThanLong']);
  });

  it('finds an I rep over 5 min where the app sizes the session; the 1000 m HM cells print stand (B17)', () => {
    const at = (rep: Step, vdot = 45, fmPlan?: Plan['fmPlan']) =>
      rules({ ...plan([{ ...week(0, 100, [[1, 'quality', [{ ...rep, repeat: 2 }]], ...CLEAN.slice(1)]), vdot }], fmPlan ? 'FM' : 'HM'), fmPlan }).filter((r) => r === 'repTooLong');
    expect(at({ zone: 'I', distanceM: 1200 })).toEqual(['repTooLong']); // 5:0x at VDOT 45
    expect(at({ zone: 'I', distanceM: 1000 }, 30)).toEqual([]);
    expect(at({ zone: 'I', distanceM: 900, durationS: 330 }, 30)).toEqual(['repTooLong']);
    expect(at({ zone: 'I', distanceM: 1200 }, 45, '2Q')).toEqual([]);
  });

  it('finds a session outside the days of its week (B17)', () => {
    const w = week(0, 40);
    const moved = (date: string): Week => ({ ...w, sessions: [...w.sessions.slice(0, -1), { ...(w.sessions.at(-1) as Session), date }] });
    expect(validatePlan(plan([moved('2027-01-11')]), input)).toEqual([{ week: 1, date: '2027-01-11', rule: 'outsideWeek' }]);
    expect(rules(plan([moved('2027-01-03')]))).toEqual(['outsideWeek']);
  });

  it('keeps every E run at most as long as the week\'s long run (owner 2026-12-11)', () => {
    const longE: Day[] = [CLEAN[0] as Day, [2, 'easy', easyRun(10, false)], ...CLEAN.slice(2)];
    expect(validatePlan(plan([week(0, 40, longE)]), input)).toEqual([{ week: 1, date: '2027-01-06', rule: 'easyLongerThanLong' }]);
  });
});
