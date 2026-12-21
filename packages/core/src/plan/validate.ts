import { BASIC, CYCLE5_HARD_WEEK_KM_TOLERANCE, EASY, FM_2Q, FM_CYCLE5, FM_NEXT_BOOK_WEEK_KM_TOLERANCE, HM_Q_PER_WEEK, HM_SESSIONS, QUALITY_LIMITS, REP_CAPS, WEEK_KM_TOLERANCE } from '../rules';
import { pacesForVdot } from '../paces';
import { addDays, daysBetween, HARD_KINDS, printedKm, sessionKm, weekday, zoneKm } from './dates';
import { easyCapKm } from './fill';
import { q1DateOf } from './fm/calendar';
import { KM_EPS, longestRecentKm, longRunKm, metresIn, minEasyRunKm, recentLongCapKm, zoneLimitKm } from './limits';
import type { FmPlanId, Goal, IsoDate, Plan, PlanInput, Session, Week } from './types';

/** FM plans by time (D19): the book's minutes stand over the zone caps; M over its limit is the `mOverCap` warning. */
export const TIME_PLANS: readonly FmPlanId[] = ['final18Time', 'basic'];

/** FM plans whose book tables print the sessions: they stand over the zone limits and the 20 min of continuous T (owner 2026-12-20). */
const PRINTED_PLANS: readonly FmPlanId[] = ['2Q', 'cycle4', 'final18', 'final12'];

export type ViolationRule =
  | 'oneSessionPerDay'
  | 'qualityLimit'
  | 'qualityPerWeek'
  | 'longRunCap'
  | 'qSpacing'
  | 'noRIBeforeLong'
  | 'q2Spacing'
  | 'easyLongerThanLong'
  | 'sessionsOverWeek'
  | 'weekOverKm'
  | 'easyTooShort'
  | 'repTooLong'
  | 'outsideWeek';
export type Violation = { week: number; date?: IsoDate; rule: ViolationRule };

/**
 * Most Q a week may hold (spec 7.3): none in Phase I (FM base weeks), week 0 or a recovery week (but see `validatePlan`). FM: 2 (book 2Q).
 * HM: 3, or 2 with 3 runs (book Ch.13 weeks, the long-run-day code counting). FM 5-week cycle and Basic: 3 (Tables 14.5, 14.2).
 */
export const maxQualityPerWeek = (w: Pick<Week, 'phase' | 'recovery' | 'taper'>, runsPerWeek: PlanInput['runsPerWeek'], goal: Goal, fmPlan?: FmPlanId): number => {
  if (w.phase === 'I' || w.phase === 'pre' || w.recovery) return 0;
  if (goal === 'HM') return runsPerWeek === 3 ? HM_Q_PER_WEEK.threeRuns : HM_Q_PER_WEEK.max;
  return fmPlan === 'cycle5' ? FM_CYCLE5.maxQPerWeek : fmPlan === 'basic' ? BASIC.maxQPerWeek : FM_2Q.maxQPerWeek;
};
/** A Q session; a long run counts when it holds M (both goals) or T (HM combos). */
const isQ = (s: Session, goal: Goal) =>
  s.kind === 'quality' || (s.kind === 'long' && (zoneKm(s, 'M') > 0 || (goal === 'HM' && zoneKm(s, 'T') > 0)));

/**
 * Every hard rule of spec 7.3 broken by `plan` (empty when the plan is valid). Used on generated plans and,
 * in M2, on agent proposals (spec 9b).
 */
export const validatePlan = (plan: Plan, input: PlanInput): Violation[] => {
  const out: Violation[] = [];
  const all = plan.weeks.flatMap((w) => w.sessions.map((s) => ({ s, week: w.index })));
  const longRuns = all.filter(({ s }) => s.kind === 'long').map(({ s }) => s);
  const byDate = new Map<IsoDate, number>();
  all.forEach(({ s }) => byDate.set(s.date, (byDate.get(s.date) ?? 0) + 1));

  /** Where the FM book weeks lie. */
  const line = { longRunDay: input.longRunDay, raceDate: plan.raceDate };
  // The 5-week cycle ends with 2Q's printed book weeks.
  const allPrinted = PRINTED_PLANS.includes(plan.fmPlan as FmPlanId);
  const tailStart = q1DateOf(FM_CYCLE5.tailWeeks, line);
  const isPrinted = (s: Session) => allPrinted || (plan.fmPlan === 'cycle5' && s.date >= tailStart);

  // HM from a 48 km peak: up to the most the tables print in one session stands over the limits (owner 2026-12-21).
  const hmPrinted = plan.goal === 'HM' && plan.peakKm >= HM_SESSIONS.printedFromPeakKm;
  const isHard = (s: Session) => s.kind === 'quality' || s.kind === 'long';
  const sum = (list: Session[], kmOf: (s: Session) => number) => list.reduce((a, s) => a + kmOf(s), 0);
  const isFullWeek = (w: Week) => w.days === 7 && !w.sessions.some((s) => s.kind === 'race');
  // The printed Q and long sessions of a full week fit in its km; else the plan is too big for the runner (owner 2026-12-20).
  // FM: a printed share of P belongs to the printed week, so the sessions of its book week count, wherever the calendar cuts it.
  const tooBig = plan.weeks.map((w, i) => {
    if (!isFullWeek(w)) return false;
    const from = q1DateOf(plan.weeks.length - i, line);
    const to = addDays(from, 7);
    const bookWeek = plan.goal === 'FM' ? all.map(({ s }) => s).filter((s) => s.date >= from && s.date < to) : w.sessions;
    return (hmPrinted || bookWeek.some(isPrinted)) && sum(bookWeek.filter(isHard), printedKm) > w.km + KM_EPS;
  });

  // One session per day.
  for (const { s, week } of all) {
    if ((byDate.get(s.date) ?? 0) > 1 && !out.some((v) => v.rule === 'oneSessionPerDay' && v.date === s.date)) {
      out.push({ week, date: s.date, rule: 'oneSessionPerDay' });
    }
  }

  for (const [i, w] of plan.weeks.entries()) {
    // Paces of the week's training VDOT (FM book blocks), else the input's.
    const paces = pacesForVdot(w.vdot ?? input.vdot);
    const byTime = TIME_PLANS.includes(plan.fmPlan as FmPlanId);

    // Every session lies on the days of its week.
    for (const s of w.sessions) {
      if (s.date < w.start || s.date >= addDays(w.start, w.days)) out.push({ week: w.index, date: s.date, rule: 'outsideWeek' });
    }

    const printed = w.sessions.some(isPrinted);

    const { tS, mS, iS, rKm } = HM_SESSIONS.printedMax;
    const printedMaxKm = hmPrinted ? { T: tS / paces.T, M: mS / paces.M, I: iS / paces.I, R: rKm } : { T: 0, M: 0, I: 0, R: 0 };
    // The HM race week's T is sized by the peak week.
    const capKm = plan.goal === 'HM' && w.sessions.some((s) => s.kind === 'race') ? plan.peakKm : w.km;
    // Fast km per session against this week's caps; a continuous T run ≤ 20 min. Sessions the book prints stand.
    for (const s of w.sessions) {
      // Time plans keep the book's minutes over the zone caps (D19); the 20-min continuous T rule still holds.
      const tooFast = !isPrinted(s) && !byTime && (['T', 'I', 'R', 'M'] as const).some((zone) => zoneKm(s, zone) > Math.max(zoneLimitKm(zone, capKm, paces[zone]), printedMaxKm[zone]) + KM_EPS);
      const tooLongT = !isPrinted(s) && s.steps.some(
        (st) => st.zone === 'T' && !st.repeat && !(hmPrinted && (st.distanceM ?? 0) <= HM_SESSIONS.t.t56Km.min * 1000) && ((st.distanceM ?? 0) / 1000) * paces.T > QUALITY_LIMITS.T.maxContinuousMinutes * 60 + KM_EPS,
      );
      if (tooFast || tooLongT) out.push({ week: w.index, date: s.date, rule: 'qualityLimit' });
      // I reps ≤ 5 min where the app sizes them; the 1000 m the HM cells print stands at any pace.
      const tooLongI = !isPrinted(s) && !byTime && s.steps.some(({ zone, distanceM = 0, durationS }) =>
        zone === 'I' && !(plan.goal === 'HM' && durationS === undefined && distanceM <= HM_SESSIONS.i1000.repM) && (durationS ?? (distanceM / 1000) * paces.I) > REP_CAPS.I.maxS + KM_EPS);
      if (tooLongI) out.push({ week: w.index, date: s.date, rule: 'repTooLong' });
    }

    // All sessions of a full week fit in its km, counted the same way where printed sessions decide. Time plans: the week's km is their sum.
    // Left out: race week's first run when it stands in this week.
    const raceWeekRun = (s: Session) => s.kind === 'easy' && daysBetween(s.date, plan.raceDate) <= 7;
    const own = w.sessions.filter((s) => !raceWeekRun(s));
    // FM hard sessions alone may pass the km a little, then the plan adds no E run: in a 5-week cycle week the app sizes, and where
    // this calendar week holds sessions of the next book week, whose km the table gives to the week after.
    const hardOnly = plan.goal === 'FM' && own.every(isHard);
    const nextBook = addDays(q1DateOf(plan.weeks.length - i, line), 7);
    const holdsNextBook = plan.goal === 'FM' && own.some((s) => isHard(s) && s.date >= nextBook);
    const tolerance = !hardOnly ? WEEK_KM_TOLERANCE
      : plan.fmPlan === 'cycle5' && !printed ? CYCLE5_HARD_WEEK_KM_TOLERANCE
      : holdsNextBook ? FM_NEXT_BOOK_WEEK_KM_TOLERANCE[plan.fmPlan === 'cycle5' ? 'cycle5' : 'other'] : WEEK_KM_TOLERANCE;
    if (tooBig[i]) out.push({ week: w.index, rule: 'sessionsOverWeek' });
    // A plan too big for the runner is found as such; where the calendar cuts its book weeks is not a second finding.
    else if (!byTime && isFullWeek(w) && !(holdsNextBook && hardOnly && tooBig.includes(true)) && sum(own, printed || hmPrinted ? printedKm : sessionKm) > w.km + tolerance + KM_EPS) out.push({ week: w.index, rule: 'weekOverKm' });

    // Q per week by runs/week and phase.
    // A recovery week may end with the next book week's Q1: the calendar weeks count from the race, the book weeks from the long-run day.
    const nextQ1 = (s: Session) => w.recovery && weekday(s.date) === input.longRunDay && daysBetween(w.start, s.date) > 3;
    const q = w.sessions.filter((s) => isQ(s, plan.goal) && !nextQ1(s)).length;
    if (q > maxQualityPerWeek(w, input.runsPerWeek, plan.goal, plan.fmPlan)) out.push({ week: w.index, rule: 'qualityPerWeek' });

    // FM: a week with a long run and two Q sessions: one Q sits 2–3 days from a long run (before or after).
    const long = w.sessions.find((s) => s.kind === 'long');
    const qs = w.sessions.filter((s) => s.kind === 'quality');
    const nearLong = (s: Session) =>
      all.some(({ s: o }) => o.kind === 'long' && [2, 3].includes(Math.abs(daysBetween(s.date, o.date))));
    if (plan.goal === 'FM' && long && qs.length === 2 && !qs.some(nearLong)) out.push({ week: w.index, rule: 'q2Spacing' });

    // No E run longer than this week's long run (owner 2026-12-11). Without one: HM the long run its km allow, at least the
    // 30-min minimum (owner 2026-12-19); FM and week 0 the last long run, else the input's longest run.
    // Race-week E runs are the book's minutes, and so are Basic's before its first long run and a run with walks.
    const lastLong = longRuns.filter((s) => s.date < w.start).at(-1);
    const maxEasyKm = !long && plan.fmPlan === 'basic' ? Infinity
      : long || plan.goal === 'FM' || w.phase === 'pre' ? easyCapKm(long ?? lastLong, input)
      : Math.max(minEasyRunKm(paces.E.slow), longRunKm({ goal: 'HM', weekKm: w.km, eSlowSecPerKm: paces.E.slow, longestRecentKm: input.longestRunKm, hmPhaseI: w.phase === 'I' }));
    const minEasyKm = metresIn(EASY.minMinutes * 60, paces.E.slow) / 1000;
    for (const s of w.sessions.filter((x) => x.kind === 'easy')) {
      const walks = s.steps.some((st) => st.zone === 'W' || st.recovery === 'walk');
      if (!walks && sessionKm(s) < minEasyKm - KM_EPS) out.push({ week: w.index, date: s.date, rule: 'easyTooShort' });
      if (!raceWeekRun(s) && sessionKm(s) > maxEasyKm + KM_EPS) out.push({ week: w.index, date: s.date, rule: 'easyLongerThanLong' });
    }

    // Long-run caps, with the longest run of the previous 6 weeks. Basic: the 110% rule only (D19, owner 2026-12-15).
    for (const s of w.sessions.filter((x) => x.kind === 'long')) {
      // Basic counts any earlier run (its M and E runs outgrow its few long runs).
      const longest = longestRecentKm(plan.fmPlan === 'basic' ? all.map(({ s: o }) => o).filter((o) => o.kind !== 'race') : longRuns, s.date, input);
      const cap = plan.fmPlan === 'basic'
        ? recentLongCapKm(longest)
        : longRunKm({ goal: plan.goal, fmPlan: plan.fmPlan, weekKm: w.km, eSlowSecPerKm: paces.E.slow, longestRecentKm: longest, hmPhaseI: w.phase === 'I' });
      // The printed M long runs, and up to 90 min of E (week 23), stand.
      if (hmPrinted && (zoneKm(s, 'M') > 0 || sessionKm(s) <= (HM_SESSIONS.e90.minutes * 60) / paces.E.slow)) continue;
      if (sessionKm(s) > cap + KM_EPS) out.push({ week: w.index, date: s.date, rule: 'longRunCap' });
    }
  }

  // FM only (the book's HM weeks have Q on consecutive days, and week 9 has T + R the day before week 10's long run):
  // no hard days in a row (5-week cycle exempt: T then R/I the next day, Table 14.5), no R or I the day before the long run.
  const hardDays = all.filter(({ s }) => HARD_KINDS.includes(s.kind)).sort((a, b) => a.s.date.localeCompare(b.s.date));
  hardDays.forEach(({ s, week }, i) => {
    const prev = hardDays[i - 1];
    if (plan.goal === 'FM' && plan.fmPlan !== 'cycle5' && prev && daysBetween(prev.s.date, s.date) === 1) out.push({ week, date: s.date, rule: 'qSpacing' });
  });
  for (const { s, week } of all) {
    if (plan.goal !== 'FM' || s.kind !== 'quality' || zoneKm(s, 'I') + zoneKm(s, 'R') === 0) continue;
    if (all.some(({ s: o }) => o.kind === 'long' && daysBetween(s.date, o.date) === 1)) out.push({ week, date: s.date, rule: 'noRIBeforeLong' });
  }
  return out;
};
