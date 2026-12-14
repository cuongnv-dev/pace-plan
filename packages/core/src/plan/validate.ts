import { PHASE_Q, Q_PER_WEEK, QUALITY_LIMITS } from '../rules';
import { pacesForVdot } from '../paces';
import { daysBetween, HARD_KINDS, sessionKm, zoneKm } from './dates';
import { KM_EPS, longestRecentKm, longRunKm, zoneLimitKm } from './limits';
import type { IsoDate, Plan, PlanInput, Session, Week } from './types';

export type ViolationRule =
  | 'oneSessionPerDay'
  | 'qualityLimit'
  | 'qualityPerWeek'
  | 'longRunCap'
  | 'qSpacing'
  | 'noRIBeforeLong'
  | 'q2Spacing'
  | 'easyLongerThanLong';
export type Violation = { week: number; date?: IsoDate; rule: ViolationRule };

/** Most Q a week may hold (spec 7.3): none in Phase I, week 0 or a recovery week; else the runs/week table, ≤ 2. */
export const maxQualityPerWeek = (w: Pick<Week, 'phase' | 'recovery' | 'taper'>, runsPerWeek: PlanInput['runsPerWeek']): number => {
  if (w.phase === 'I' || w.phase === 'pre' || w.recovery) return 0;
  return Math.min(PHASE_Q.maxPerWeek, Q_PER_WEEK[runsPerWeek][w.taper ? 'taper' : w.phase]);
};
const isQ = (s: Session, goal: Plan['goal']) => s.kind === 'quality' || (goal === 'FM' && s.kind === 'long' && zoneKm(s, 'M') > 0);

/**
 * Every hard rule of spec 7.3 broken by `plan` (empty when the plan is valid). Used on generated plans and,
 * in M2, on agent proposals (spec 9b).
 */
export const validatePlan = (plan: Plan, input: PlanInput): Violation[] => {
  const out: Violation[] = [];
  const paces = pacesForVdot(input.vdot);
  const all = plan.weeks.flatMap((w) => w.sessions.map((s) => ({ s, week: w.index })));
  const longRuns = all.filter(({ s }) => s.kind === 'long').map(({ s }) => s);
  const byDate = new Map<IsoDate, number>();
  all.forEach(({ s }) => byDate.set(s.date, (byDate.get(s.date) ?? 0) + 1));

  // One session per day.
  for (const { s, week } of all) {
    if ((byDate.get(s.date) ?? 0) > 1 && !out.some((v) => v.rule === 'oneSessionPerDay' && v.date === s.date)) {
      out.push({ week, date: s.date, rule: 'oneSessionPerDay' });
    }
  }

  for (const w of plan.weeks) {

    // Fast km per session against this week's caps; a continuous T run ≤ 20 min.
    for (const s of w.sessions) {
      const tooFast = (['T', 'I', 'R', 'M'] as const).some((zone) => zoneKm(s, zone) > zoneLimitKm(zone, w.km, paces[zone]) + KM_EPS);
      const tooLongT = s.steps.some(
        (st) => st.zone === 'T' && !st.repeat && ((st.distanceM ?? 0) / 1000) * paces.T > QUALITY_LIMITS.T.maxContinuousMinutes * 60 + KM_EPS,
      );
      if (tooFast || tooLongT) out.push({ week: w.index, date: s.date, rule: 'qualityLimit' });
    }

    // Q per week by runs/week and phase.
    const q = w.sessions.filter((s) => isQ(s, plan.goal)).length;
    if (q > maxQualityPerWeek(w, input.runsPerWeek)) out.push({ week: w.index, rule: 'qualityPerWeek' });

    // A week with a long run and two Q sessions: one Q sits 2–3 days from a long run (before or after).
    const long = w.sessions.find((s) => s.kind === 'long');
    const qs = w.sessions.filter((s) => s.kind === 'quality');
    const nearLong = (s: Session) =>
      all.some(({ s: o }) => o.kind === 'long' && [2, 3].includes(Math.abs(daysBetween(s.date, o.date))));
    if (long && qs.length === 2 && !qs.some(nearLong)) out.push({ week: w.index, rule: 'q2Spacing' });

    // No E run longer than this week's long run (owner 2026-12-11).
    for (const s of w.sessions.filter((x) => x.kind === 'easy' && long && sessionKm(x) > sessionKm(long) + KM_EPS)) {
      out.push({ week: w.index, date: s.date, rule: 'easyLongerThanLong' });
    }

    // Long-run caps, with the longest run of the previous 30 days.
    for (const s of w.sessions.filter((x) => x.kind === 'long')) {
      const longest = longestRecentKm(longRuns, s.date, input);
      const cap = longRunKm({ weekKm: w.km, eSlowSecPerKm: paces.E.slow, longestRecentKm: longest });
      if (sessionKm(s) > cap + KM_EPS) out.push({ week: w.index, date: s.date, rule: 'longRunCap' });
    }
  }

  // Spacing: an E or rest day between hard days; no R or I the day before the long run.
  const hardDays = all.filter(({ s }) => HARD_KINDS.includes(s.kind)).sort((a, b) => a.s.date.localeCompare(b.s.date));
  hardDays.forEach(({ s, week }, i) => {
    const prev = hardDays[i - 1];
    if (prev && daysBetween(prev.s.date, s.date) === 1) out.push({ week, date: s.date, rule: 'qSpacing' });
  });
  for (const { s, week } of all) {
    if (s.kind !== 'quality' || zoneKm(s, 'I') + zoneKm(s, 'R') === 0) continue;
    if (all.some(({ s: o }) => o.kind === 'long' && daysBetween(s.date, o.date) === 1)) out.push({ week, date: s.date, rule: 'noRIBeforeLong' });
  }
  return out;
};
