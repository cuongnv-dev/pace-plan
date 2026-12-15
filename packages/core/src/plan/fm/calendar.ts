import type { PlanCalendar } from '../calendar';
import { addDays } from '../dates';
import type { IsoDate } from '../types';
import { raceCalendar } from '../hm/calendar';

/**
 * Book weeks counted back from race day (FM, spec 7.3): every week starts on the race weekday and race week holds
 * days 7…1 plus race day (8 days). Built on `raceCalendar` for the day before race day, then the last week gets race day.
 */
export const fmCalendar = (today: IsoDate, raceDate: IsoDate): PlanCalendar => {
  const c = raceCalendar(today, addDays(raceDate, -1));
  const last = c.weeks.at(-1);
  if (last) last.days += 1;
  return c;
};

/** Book week number (weeks to race) of calendar week `index` (1-based) in a plan of `n` weeks. */
export const weeksToRace = (n: number, index: number): number => n - index + 1;
