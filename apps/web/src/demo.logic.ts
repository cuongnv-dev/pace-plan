import {
  addDays, checkMinimums, completeLongestRun, generatePlan, goalGaps, hmBlockKm, MINIMUMS, mondayWeeks, pacesForVdot, PLAN_INPUT_LIMITS, planVolume,
  raceTimeForVdot, RACE_DISTANCE_M, sessionKm, shownVdot, suggestFmPlan, trainingWeekCount, weekday, weekSessionsKm,
  type Goal, type IsoDate, type PlanInput, type RunsPerWeek, type Session, type ZonePaces,
} from '@paceplan/core';
import type { TFunction } from 'i18next';

import { formatDuration, readForm, type FormValues } from '../../mobile/src/components/ResultForm/resultForm.logic';
import { barZone, sessionCard, sessionTitle } from '../../mobile/src/components/SessionCard/sessionCard.logic';
import { formatDayMonth, formatFullDate } from '../../mobile/src/i18n/formatDate';

export type DemoInput = { race: Exclude<FormValues['distance'], 'custom'>; time: string; km: number; runs: number; goal: Goal; weeks: number };

/** What the visitor is not asked. The page says so under the sentence; the app asks for all of it. */
const ASSUMED = { longestShare: 0.3, consistentWeeks: '6+', fastWorkouts6w: true, longRunDay: 6 } as const;
/** Whole weeks to a Sunday race that the plan window (84–182 days) always holds. */
export const DEMO_WEEKS = { min: 13, max: 26, start: 18 };

type ShownZone = 'E' | 'M' | 'T' | 'I' | 'R' | 'race';
export type DemoDay = { date: IsoDate; weekday: number; day: number; title: string; km: string; kmValue: number; zone: ShownZone; card: ReturnType<typeof sessionCard> } | { date: IsoDate; weekday: number; day: number; title: string; km: null };
export type DemoWeek = { index: number; range: string; km: number; tag: string | null; days: DemoDay[] };
export type Demo =
  | { ok: true; vdot: number; paces: ZonePaces; raceDate: string; predicted: string; planName: string | null; /** The app's own warning that a marathon time from a shorter race is often too fast. */ caution: string | null; sessions: number; totalKm: number; peakKm: number; weeks: DemoWeek[] }
  | { ok: false; field: 'time' | 'km'; message: string };

/** The Sunday `weeks` weeks ahead, inside the plan window. */
export const raceSunday = (today: IsoDate, weeks: number): IsoDate => {
  const day = addDays(today, weeks * 7);
  return addDays(day, -((weekday(day) + 1) % 7)); // back to the Sunday, so 26 weeks never pass 182 days
};

/** Result → VDOT → paces → plan, with the app's own core and texts. */
export function demo({ race, time, km, runs, goal, weeks }: DemoInput, today: Date, isoToday: IsoDate, t: TFunction): Demo {
  const form = readForm({ distance: race, customKm: '', duration: time, date: today }, today);
  if (!form.ok) {
    const code = form.errors.duration ?? form.errors.result ?? 'durationInvalid';
    return { ok: false, field: 'time', message: t(`errors.${code}`, { min: '3:30', max: '6:00:00' }) };
  }
  const { min, max } = PLAN_INPUT_LIMITS.kmPerWeek;
  if (!(km >= min && km <= max)) return { ok: false, field: 'km', message: t('errors.kmOutOfRange', { min, max }) };

  const vdot = shownVdot(form.result.distanceM, form.result.durationS);
  const longest = Math.min(PLAN_INPUT_LIMITS.longestRunKm.max, Math.max(PLAN_INPUT_LIMITS.longestRunKm.min, Math.round(km * ASSUMED.longestShare)));
  const goalTimeS = Math.round(raceTimeForVdot(RACE_DISTANCE_M[goal], vdot));
  const input: PlanInput = completeLongestRun({
    goal, today: isoToday, raceDate: raceSunday(isoToday, weeks), goalTimeS, runsPerWeek: runs as RunsPerWeek, longRunDay: ASSUMED.longRunDay,
    currentKmPerWeek: km, longestRunKm: longest, vdot, consistentWeeks: ASSUMED.consistentWeeks, fastWorkouts6w: ASSUMED.fastWorkouts6w,
  });
  const [block] = checkMinimums(input, null).block;
  if (block) return { ok: false, field: 'km', message: t(`errors.${block}`, { km: block === 'fmKmTooLow' ? MINIMUMS.FM.blockKm : hmBlockKm(vdot) }) };

  const fmPlan = goal === 'FM' ? suggestFmPlan(input).default : undefined;
  const plan = generatePlan({ ...input, fmPlan });
  const volume = planVolume(plan);
  const pacesOn = (date: IsoDate) => {
    const week = plan.weeks.find((w) => date >= w.start && date < addDays(w.start, w.days));
    return pacesForVdot(week?.vdot ?? vdot); // a marathon block may train below the runner's VDOT
  };
  const dayOf = (date: IsoDate, session: Session | undefined): DemoDay => {
    const base = { date, weekday: weekday(date), day: Number(date.slice(8)) };
    if (!session) return { ...base, title: t('plan.rest'), km: null };
    const card = sessionCard(session, pacesOn(date), t);
    return { ...base, title: sessionTitle(session, t), km: card.km, kmValue: sessionKm(session), zone: barZone(session) ?? 'race', card };
  };
  const shown = mondayWeeks(plan);
  return {
    ok: true,
    vdot,
    paces: pacesForVdot(vdot),
    raceDate: formatFullDate(plan.raceDate),
    // The ambitious goal the app accepts after this plan (owner 2026-12-22): core has no race-day prediction of its own.
    predicted: formatDuration(Math.ceil(raceTimeForVdot(RACE_DISTANCE_M[goal], vdot + goalGaps(vdot, trainingWeekCount(plan)).ambitious))),
    planName: fmPlan ? t(`planChoice.plans.${fmPlan}.name`) : null,
    caution: checkMinimums(input, plan).fmOverPredicts ? t('planReview.warning.fmOverPredicts') : null,
    sessions: shown.reduce((n, w) => n + w.sessions.length, 0),
    totalKm: volume.totalKm,
    peakKm: volume.peakKm,
    weeks: shown.map((w) => ({
      index: w.index,
      range: `${formatDayMonth(w.start)} – ${formatDayMonth(addDays(w.start, 6))}`,
      km: weekSessionsKm(w),
      tag: w.tag && t(`plan.${w.tag}`),
      days: Array.from({ length: 7 }, (_, i) => addDays(w.start, i))
        .filter((d) => d >= isoToday && d <= plan.raceDate)
        .map((d) => dayOf(d, w.sessions.find((s) => s.date === d))),
    })),
  };
}
