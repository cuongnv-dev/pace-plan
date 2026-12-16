import { addDays, trainingWeekCount, weekday, weekSessionsKm, type IsoDate, type Plan, type PlanInput } from '@paceplan/core';
import type { TFunction } from 'i18next';

import { barZone, formatDuration, sessionKmText, sessionTitle, type Zone } from '@/components';
import { formatDate, formatDayMonth, formatFullDate } from '@/i18n/formatDate';

/** `session` null = rest day; its `zone` null = race. */
export type PlanDayView = {
  date: IsoDate;
  weekday: string;
  day: string;
  isToday: boolean;
  session: { title: string; km: string; zone: Zone | null } | null;
  label: string;
};
/** `total` says so when the week has no session (D5d). The `label`s are what VoiceOver reads. */
export type PlanWeekView = {
  index: number;
  title: string;
  range: string;
  total: string;
  tags: string[];
  isCurrent: boolean;
  days: PlanDayView[];
  label: string;
};

/** The plan's own weeks, not Mon–Sun (D5a), with every day of each. */
export const planWeeks = (plan: Plan, today: IsoDate, t: TFunction): PlanWeekView[] =>
  plan.weeks.map((week) => {
    const days = Array.from({ length: week.days }, (_, i): PlanDayView => {
      const date = addDays(week.start, i);
      const session = week.sessions.find((s) => s.date === date);
      const day = {
        date,
        weekday: t(`profile.day${weekday(date)}`),
        day: String(Number(date.slice(8))),
        isToday: date === today,
        session: session ? { title: sessionTitle(session, t), km: sessionKmText(session, t), zone: barZone(session) } : null,
      };
      return { ...day, label: spokenDay(day, t) };
    });
    const view = {
      index: week.index,
      title: t('plan.week', { week: week.index }),
      range: `${formatDayMonth(week.start)} – ${formatDayMonth(addDays(week.start, week.days - 1))}`,
      total: week.sessions.length ? t('plan.total', { km: t('session.km', { km: weekSessionsKm(week) }) }) : t('plan.noRuns'),
      tags: [...(week.recovery ? [t('plan.recovery')] : []), ...(week.taper ? [t('plan.taper')] : [])],
      isCurrent: days.some((d) => d.isToday),
      days,
    };
    return { ...view, label: spokenWeek(view, t) };
  });

/** The lines on top of the screen: goal and FM plan name, race date and goal time, weeks and highest week km (D5k). */
export const planSummary = ({ input, plan }: { input: PlanInput; plan: Plan }, t: TFunction) => ({
  name: plan.fmPlan ? t('plan.fm', { plan: t(`planChoice.plans.${plan.fmPlan}.name`) }) : t('plan.hm'),
  race: t('plan.race', { date: formatFullDate(plan.raceDate), time: formatDuration(input.goalTimeS) }),
  volume: t('plan.volume', { weeks: trainingWeekCount(plan), peakKm: Math.max(...plan.weeks.map(weekSessionsKm)) }),
});

/** A week's header as VoiceOver reads it: the range in words, and "this week", which is only an outline on screen. */
export const spokenWeek = (week: Omit<PlanWeekView, 'label'>, t: TFunction): string =>
  [
    week.title,
    ...(week.isCurrent ? [t('plan.thisWeek')] : []),
    t('zones.spokenRange', { from: formatDate(week.days[0].date), to: formatDate(week.days[week.days.length - 1].date) }),
    week.total,
    ...week.tags,
  ].join(', ');

/** A day as VoiceOver reads it, one phrase. */
export const spokenDay = ({ date, isToday, session }: Omit<PlanDayView, 'label'>, t: TFunction): string =>
  [...(isToday ? [t('today.title')] : []), formatDate(date), ...(session ? [session.title, session.km] : [t('plan.rest')])].join(', ');
