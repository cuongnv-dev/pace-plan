import { RACE_DISTANCE_M } from '../../distances';
import { sessionKm } from '../dates';
import type { FmPlanId, IsoDate, Plan, Session, Week } from '../types';

/** The marathon itself, last session of the race week. */
export const fmRaceSession = (raceDate: IsoDate): Session => ({ date: raceDate, kind: 'race', steps: [{ zone: 'race', distanceM: RACE_DISTANCE_M.FM }] });

/** An FM plan from its weeks: the longest long run (0 when none) read from them. */
export const fmPlanOf = (id: FmPlanId, raceDate: IsoDate, weeks: Week[], peakKm: number): Plan => {
  const longKms = weeks.flatMap((wk) => wk.sessions.filter((s) => s.kind === 'long').map(sessionKm));
  return { goal: 'FM', raceDate, weeks, peakKm, maxLongRunKm: longKms.length ? Math.max(...longKms) : 0, fmPlan: id };
};
