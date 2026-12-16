import { addDays, mondayWeeks, planDays, planVolume, weekday, weekSessionsKm, type IsoDate, type Plan, type PlanInput, type Session } from '@paceplan/core';
import type { TFunction } from 'i18next';

import { barZone, formatDuration, sessionKmText, sessionTitle, type Zone } from '@/components';
import { formatDate, formatDayMonth, formatFullDate } from '@/i18n/formatDate';

/** `session` null = rest day; its `zone` null = race. `outside`: the first or last week's days before the plan starts or after the race. */
export type PlanDayView = {
  date: IsoDate;
  weekday: string;
  day: string;
  isToday: boolean;
  outside: boolean;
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

/** A week with only the race says so: the race is not in the week km. */
const weekTotal = (sessions: Session[], t: TFunction) =>
  !sessions.length
    ? t('plan.noRuns')
    : sessions.every((s) => s.kind === 'race')
      ? t('session.title.race')
      : t('plan.total', { km: t('session.km', { km: weekSessionsKm({ sessions }) }) });

/** The plan by calendar week, always Monday to Sunday (owner 2026-12-16). */
export const planWeeks = (plan: Plan, today: IsoDate, t: TFunction): PlanWeekView[] => {
  const { first, last } = planDays(plan);
  return mondayWeeks(plan).map(({ index, start, sessions, tag }) => {
    const days = Array.from({ length: 7 }, (_, i): PlanDayView => {
      const date = addDays(start, i);
      const session = sessions.find((s) => s.date === date);
      const outside = date < first || date > last;
      const day = {
        date,
        weekday: t(`profile.day${weekday(date)}`),
        day: String(Number(date.slice(8))),
        isToday: date === today && !outside,
        outside,
        session: session ? { title: sessionTitle(session, t), km: sessionKmText(session, t), zone: barZone(session) } : null,
      };
      return { ...day, label: spokenDay(day, t) };
    });
    const view = {
      index,
      title: t('plan.week', { week: index }),
      range: `${formatDayMonth(start)} – ${formatDayMonth(addDays(start, 6))}`,
      total: weekTotal(sessions, t),
      tags: tag ? [t(`plan.${tag}`)] : [],
      isCurrent: days.some((d) => d.isToday),
      days,
    };
    return { ...view, label: spokenWeek(view, t) };
  });
};

/** The lines on top of the screen: goal and FM plan name, race date and goal time, weeks and highest week km (D5k). */
export const planSummary = ({ input, plan }: { input: PlanInput; plan: Plan }, t: TFunction) => ({
  name: plan.fmPlan ? t('plan.fm', { plan: t(`planChoice.plans.${plan.fmPlan}.name`) }) : t('plan.hm'),
  race: t('plan.race', { date: formatFullDate(plan.raceDate), time: formatDuration(input.goalTimeS) }),
  volume: t('plan.volume', planVolume(plan)),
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
export const spokenDay = ({ date, isToday, outside, session }: Omit<PlanDayView, 'label'>, t: TFunction): string =>
  [...(isToday ? [t('today.title')] : []), formatDate(date), ...(session ? [session.title, session.km] : [t(outside ? 'plan.outside' : 'plan.rest')])].join(', ');
