import { PLAN_WEEKS } from '../../rules';
import type { PlanCalendar } from '../calendar';
import { addDays, daysBetween } from '../dates';
import type { IsoDate } from '../types';

/**
 * 7-day weeks ending on race day (HM, spec 7.3): every week ends on the race weekday. Leftover days at the start
 * become week 0 (fewer than 4) or a partial week 1, as `planCalendar` does.
 */
export const raceCalendar = (today: IsoDate, raceDate: IsoDate): PlanCalendar => {
  const days = daysBetween(today, raceDate) + 1;
  const left = days % 7;
  const full = (days - left) / 7;
  const partial = left >= PLAN_WEEKS.partialWeekMinDays;
  const weeks = partial ? [{ index: 1, start: today, days: left }] : [];
  for (let i = 0; i < full; i++) weeks.push({ index: weeks.length + 1, start: addDays(today, left + 7 * i), days: 7 });
  return { week0: left > 0 && !partial ? { start: today, days: left } : null, weeks };
};
