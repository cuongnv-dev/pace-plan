import type { Plan } from '@paceplan/core';

/** The session on `date` with its week; null when there is none, or when `date` is no date of the plan at all. */
export const sessionOn = (plan: Plan, date: string) =>
  plan.weeks.flatMap((week) => week.sessions.map((session) => ({ session, week }))).find(({ session }) => session.date === date) ?? null;
