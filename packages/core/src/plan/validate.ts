import { MID_TEST, PHASE_Q, Q_PER_WEEK, QUALITY_LIMITS, VOLUME } from '../rules';
import { pacesForVdot } from '../paces';
import { daysBetween, fastKm, HARD_KINDS, sessionKm, zoneKm } from './dates';
import { longestRecentKm, longRunKm, zoneLimitKm } from './limits';
import type { IsoDate, Plan, PlanInput, Session, Week } from './types';

export type ViolationRule =
  | 'oneSessionPerDay'
  | 'tenPercent'
  | 'qualityLimit'
  | 'qualityPerWeek'
  | 'easyShare'
  | 'longRunCap'
  | 'qSpacing'
  | 'noRIBeforeLong'
  | 'postTestRecovery'
  | 'q2Spacing'
  | 'easyLongerThanLong';
export type Violation = { week: number; date?: IsoDate; rule: ViolationRule };

const EPS = 1e-6;
/** More than 20% of the km run at T/I/R (spec 7.3: ≥ 80% easy); test and race sessions are left out. */
export const breaksEasyShare = (sessions: Session[]): boolean => {
  const counted = sessions.filter((s) => s.kind !== 'test' && s.kind !== 'race');
  const total = counted.reduce((sum, s) => sum + sessionKm(s), 0);
  const hard = counted.reduce((sum, s) => sum + fastKm(s), 0);
  return total > 0 && hard > (1 - QUALITY_LIMITS.minEasyShare) * total + EPS;
};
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

  // 10% rule against the highest of the previous 3 full weeks (scaled week 0 / partial week 1 are skipped).
  const full = plan.weeks.filter((w) => w.index >= 1 && w.days === 7);
  full.forEach((w, i) => {
    const prev = full.slice(Math.max(0, i - VOLUME.riseLookbackWeeks), i).map((p) => p.km);
    if (prev.length && w.km > VOLUME.maxRise * Math.max(...prev) + EPS) out.push({ week: w.index, rule: 'tenPercent' });
  });

  for (const w of plan.weeks) {

    // Fast km per session: T/I/R against this week's km, M against its km/min cap, T under the split limit.
    for (const s of w.sessions) {
      const tooFast = (['T', 'I', 'R', 'M'] as const).some((zone) => zoneKm(s, zone) > zoneLimitKm(zone, w.km, paces[zone]) + EPS);
      const tooLongT = zoneKm(s, 'T') * paces.T > QUALITY_LIMITS.T.maxSplitMinutes * 60 + EPS;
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
    for (const s of w.sessions.filter((x) => x.kind === 'easy' && long && sessionKm(x) > sessionKm(long) + EPS)) {
      out.push({ week: w.index, date: s.date, rule: 'easyLongerThanLong' });
    }

    // ≥ 80% easy (E + M), race and test sessions excluded.
    if (breaksEasyShare(w.sessions)) out.push({ week: w.index, rule: 'easyShare' });

    // Long-run caps, with the longest run of the previous 30 days.
    for (const s of w.sessions.filter((x) => x.kind === 'long')) {
      const longest = longestRecentKm(longRuns, s.date, input);
      const cap = longRunKm({ weekKm: w.km, eSlowSecPerKm: paces.E.slow, longestRecentKm: longest });
      if (sessionKm(s) > cap + EPS) out.push({ week: w.index, date: s.date, rule: 'longRunCap' });
    }
  }

  // Spacing: an E or rest day between hard days; no R or I the day before the long run; recovery after the test.
  const hardDays = all.filter(({ s }) => HARD_KINDS.includes(s.kind)).sort((a, b) => a.s.date.localeCompare(b.s.date));
  hardDays.forEach(({ s, week }, i) => {
    const prev = hardDays[i - 1];
    if (prev && daysBetween(prev.s.date, s.date) === 1) out.push({ week, date: s.date, rule: 'qSpacing' });
  });
  for (const { s, week } of all) {
    if (s.kind !== 'quality' || zoneKm(s, 'I') + zoneKm(s, 'R') === 0) continue;
    if (all.some(({ s: o }) => o.kind === 'long' && daysBetween(s.date, o.date) === 1)) out.push({ week, date: s.date, rule: 'noRIBeforeLong' });
  }
  for (const { s: test } of all.filter(({ s }) => s.kind === 'test')) {
    const days = Math.ceil(zoneKm(test, 'race') / MID_TEST.kmPerRecoveryDay);
    for (const { s, week } of all) {
      const after = daysBetween(test.date, s.date);
      if (isQ(s, plan.goal) && after >= 1 && after <= days) out.push({ week, date: s.date, rule: 'postTestRecovery' });
    }
  }
  return out;
};
