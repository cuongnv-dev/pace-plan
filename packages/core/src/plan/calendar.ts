import { PLAN_WEEKS } from '../rules';
import { addDays, daysBetween, mondayOf, weekday } from './dates';
import type { IsoDate } from './types';

export type CalendarWeek = { index: number; start: IsoDate; days: number };
export type PlanCalendar = { week0: { start: IsoDate; days: number } | null; weeks: CalendarWeek[] };

/**
 * Mon–Sun weeks from today to race day (spec 7.3). Leftover days before the first Monday become
 * week 0 (fewer than 4) or a partial week 1. The last week ends on race day.
 */
export const planCalendar = (today: IsoDate, raceDate: IsoDate): PlanCalendar => {
  const leftover = weekday(today) === 0 ? 0 : 7 - weekday(today);
  const firstMonday = addDays(today, leftover);
  const raceMonday = mondayOf(raceDate);
  const fullWeeks = daysBetween(firstMonday, raceMonday) / 7 + 1;

  const weeks: CalendarWeek[] = [];
  const partial = leftover >= PLAN_WEEKS.partialWeekMinDays;
  if (partial) weeks.push({ index: 1, start: today, days: leftover });
  for (let i = 0; i < fullWeeks; i++) {
    const start = addDays(firstMonday, i * 7);
    const days = start === raceMonday ? weekday(raceDate) + 1 : 7;
    weeks.push({ index: weeks.length + 1, start, days });
  }
  const week0 = leftover > 0 && !partial ? { start: today, days: leftover } : null;
  return { week0, weeks };
};
