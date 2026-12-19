import type { IsoDate, Plan, RunLog, Session } from '@paceplan/core';

import { isStrides, mainZones } from '@/components';

/** The session on `date` with its week; null when there is none, or when `date` is no date of the plan at all. */
export const sessionOn = (plan: Plan, date: string) =>
  plan.weeks.flatMap((week) => week.sessions.map((session) => ({ session, week }))).find(({ session }) => session.date === date) ?? null;

/** The runs of a day, without those tied to another plan's session: they stay with the archived plan (spec 7.2). */
export const runsOn = (date: string, runs: RunLog[], sessionIds: Record<IsoDate, number>) =>
  runs.filter((r) => r.date === date && (r.sessionId === null || Object.values(sessionIds).includes(r.sessionId)));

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
