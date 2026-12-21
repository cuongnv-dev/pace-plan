import { addDays, formatKm, mondayWeeks, planDays, sessionsKm, weekday, weekRunKm, weekSessionsKm, type IsoDate, type Plan, type RunLog, type Session } from '@paceplan/core';
import type { TFunction } from 'i18next';

import { barZone, sessionKmText, sessionTitle, type Zone } from '@/components';
import { formatDate, formatDayMonth } from '@/i18n/formatDate';
import { spokenText } from '@/i18n/spoken.logic';

/** `session` null = rest day; its `zone` null = race. `outside`: the first or last week's days before the plan starts or after the race.
 *  `run`: the km of all runs of the day; `runKm`: its number alone. `tied`: the session has its run. `opens`: the day has a detail to open. */
export type PlanDayView = {
  date: IsoDate;
  weekday: string;
  day: string;
  isToday: boolean;
  outside: boolean;
  session: { title: string; km: string; zone: Zone | null } | null;
  run: string | null;
  runKm: string | null;
  tied: boolean;
  opens: boolean;
  label: string;
};
/** `total` says so when the week has no session (D5d). `done`: what was run so far. `spokenDone` and the `label`s are what VoiceOver reads. */
export type PlanWeekView = {
  index: number;
  title: string;
  range: string;
  total: string;
  done: string | null;
  spokenDone: string | null;
  tags: string[];
  isCurrent: boolean;
  days: PlanDayView[];
  label: string;
};

/** The session on `date` with its week; null when there is none, or when `date` is no date of the plan at all. */
export const sessionOn = (plan: Plan, date: string) =>
  plan.weeks.flatMap((week) => week.sessions.map((session) => ({ session, week }))).find(({ session }) => session.date === date) ?? null;

/** The runner picked the run for a session of a plan that is archived now: it stays there (spec 7.2). */
export const ofEarlierPlan = (run: RunLog, sessionIds: Record<IsoDate, number>) =>
  run.sessionId !== null && !Object.values(sessionIds).includes(run.sessionId);

/** A week with only the race says so: the race is not in the week km. */
const weekTotal = (sessions: Session[], t: TFunction) =>
  !sessions.length
    ? t('plan.noRuns')
    : sessions.every((s) => s.kind === 'race')
      ? t('session.title.race')
      : t('plan.total', { km: t('session.km', { km: weekSessionsKm({ sessions }) }) });

/** Synced runs, the id of each planned session by its day, and the races of earlier plans. */
type DoneRuns = { runs: RunLog[]; sessionIds: Record<IsoDate, number>; pastRaces: Record<IsoDate, number> };

/** Null before the week starts and without a run in it. The race is in neither km. An optional session is not in the planned km: leaving it out is no miss. */
const weekDone = (start: IsoDate, sessions: Session[], plan: Plan, today: IsoDate, { runs, sessionIds, pastRaces }: DoneRuns, t: TFunction) => {
  const runKm = start <= today ? weekRunKm(start, runs, { ...pastRaces, [plan.raceDate]: sessionIds[plan.raceDate] }) : 0;
  const shownM = Math.round(runKm * 10) * 100;
  if (!shownM) return null;
  const km = formatKm(shownM);
  const required = { sessions: sessions.filter((s) => !s.optional) };
  const planned = sessionsKm(required);
  return planned ? t('plan.done', { km, planned: weekSessionsKm(required), percent: Math.round((runKm / planned) * 100) }) : t('plan.doneUnplanned', { km });
};

/** The km of all runs of a day; null without a run. */
const dayRunKm = (date: IsoDate, runs: RunLog[]) => {
  const shown = runs.filter((r) => r.date === date);
  const distanceM = shown.reduce((sum, r) => sum + r.distanceM, 0);
  return shown.length ? formatKm(Math.round(distanceM / 100) * 100) : null;
};

/** The plan by calendar week, always Monday to Sunday (owner 2026-12-16). */
export const planWeeks = (plan: Plan, today: IsoDate, t: TFunction, done?: DoneRuns): PlanWeekView[] => {
  const { first, last } = planDays(plan);
  return mondayWeeks(plan).map(({ index, start, sessions, tag }) => {
    const days = Array.from({ length: 7 }, (_, i): PlanDayView => {
      const date = addDays(start, i);
      const session = sessions.find((s) => s.date === date);
      const outside = date < first || date > last;
      const runKm = done ? dayRunKm(date, done.runs) : null;
      const day = {
        date,
        weekday: t(`profile.day${weekday(date)}`),
        day: String(Number(date.slice(8))),
        isToday: date === today && !outside,
        outside,
        session: session ? { title: sessionTitle(session, t), km: sessionKmText(session, t), zone: barZone(session) } : null,
        run: runKm && t('session.km', { km: runKm }),
        runKm,
        tied: !!session && !!done?.runs.some((r) => r.sessionId === done.sessionIds[date]),
        opens: !!session || runKm !== null,
      };
      return { ...day, label: spokenDay(day, t) };
    });
    const doneText = done ? weekDone(start, sessions, plan, today, done, t) : null;
    const view = {
      index,
      title: t('plan.week', { week: index }),
      range: `${formatDayMonth(start)} – ${formatDayMonth(addDays(start, 6))}`,
      total: weekTotal(sessions, t),
      done: doneText,
      spokenDone: doneText && spokenText(doneText, t),
      tags: tag ? [t(`plan.${tag}`)] : [],
      isCurrent: days.some((d) => d.isToday),
      days,
    };
    return { ...view, label: spokenWeek(view, t) };
  });
};

type SpokenWeek = Pick<PlanWeekView, 'title' | 'total' | 'tags' | 'isCurrent'> & { spokenDone?: string | null; days: Pick<PlanDayView, 'date'>[] };
/** A week's header as VoiceOver reads it: the range in words, and "this week", which is only an outline on screen. */
export const spokenWeek = (week: SpokenWeek, t: TFunction): string =>
  [
    week.title,
    ...(week.isCurrent ? [t('plan.thisWeek')] : []),
    t('zones.spokenRange', { from: formatDate(week.days[0].date), to: formatDate(week.days[week.days.length - 1].date) }),
    week.total,
    ...(week.spokenDone ? [week.spokenDone] : []),
    ...week.tags,
  ].join(', ');

type SpokenDay = Pick<PlanDayView, 'date' | 'isToday' | 'outside' | 'session'> & { run?: string | null; tied?: boolean };
/** A day as VoiceOver reads it, one phrase. */
export const spokenDay = ({ date, isToday, outside, session, run, tied }: SpokenDay, t: TFunction): string =>
  [
    ...(isToday ? [t('today.title')] : []),
    formatDate(date),
    ...(session ? [session.title, session.km] : [t(outside ? 'plan.outside' : 'plan.rest')]),
    ...(tied ? [t('plan.dayTied')] : []),
    ...(run ? [t('plan.dayDone', { km: run })] : []),
  ].join(', ');
