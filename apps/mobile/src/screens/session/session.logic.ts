import type { IsoDate, Plan, RunLog, Session } from '@paceplan/core';

import { isStrides, mainZones } from '@/components';
import { ofEarlierPlan } from '@/data/planWeeks.logic';

/** The runs of a day that its session can have; without a session, all of them. */
export const runsOn = (date: string, runs: RunLog[], sessionIds: Record<IsoDate, number>) =>
  runs.filter((r) => r.date === date && (sessionIds[date] === undefined || !ofEarlierPlan(r, sessionIds)));

/** Which advice texts fit a session: one per fast zone, or the easy / long one when it has none, then strides; none for a race or a test. */
export function adviceKeys(session: Session) {
  const { kind, steps } = session;
  if (kind === 'race' || kind === 'test') return [];
  const zones = mainZones(session);
  const base = zones.length ? zones : [kind === 'long' ? ('long' as const) : ('easy' as const)];
  return [...base, ...(steps.some(isStrides) ? ['strides' as const] : [])];
}

/** The form for the result of a race run on this session's day, from that day on; null for a session that is no race. */
export function resultLink({ kind, date, raceSlot }: Session, goal: Plan['goal'], today: IsoDate) {
  if (date > today || !(kind === 'race' || raceSlot)) return null;
  return `/new-result?date=${date}${kind === 'race' ? `&distance=${goal}` : ''}` as const;
}
