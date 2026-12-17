import type { IsoDate, Plan, Session, Week } from '@paceplan/core';

export type TodayView =
  | { kind: 'noPlan' }
  | { kind: 'session'; session: Session; week: Week }
  | { kind: 'rest'; next: Session; week: Week }
  | { kind: 'finished' };

/** What Today shows: the day's session, else the next one. Weeks and their sessions are in date order. */
export function todayView(plan: Plan | null, today: IsoDate): TodayView {
  if (!plan) return { kind: 'noPlan' };
  for (const week of plan.weeks) {
    const session = week.sessions.find((s) => s.date >= today);
    if (session) return session.date === today ? { kind: 'session', session, week } : { kind: 'rest', next: session, week };
  }
  return { kind: 'finished' };
}
