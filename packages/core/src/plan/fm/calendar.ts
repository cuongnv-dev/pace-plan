import type { PlanCalendar } from '../calendar';
import { FM_2Q } from '../../rules';
import { addDays, lastWeekday } from '../dates';
import type { IsoDate, PlanInput } from '../types';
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

/**
 * First day (Q1) of book week `w`, all on one line of dates (spec 7.3): week 2's is the last long-run day at least 14 days before the
 * race, the others whole weeks earlier. A calendar week holds days of book weeks `w` and `w` − 1; the days between week 2 and race week are E only.
 */
export const q1DateOf = (w: number, { raceDate, longRunDay }: Pick<PlanInput, 'raceDate' | 'longRunDay'>): IsoDate =>
  addDays(lastWeekday(addDays(raceDate, -FM_2Q.lastQ1MinDaysBeforeRace), longRunDay), -7 * (w - 2));
