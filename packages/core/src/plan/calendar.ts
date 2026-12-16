import type { IsoDate } from './types';

export type CalendarWeek = { index: number; start: IsoDate; days: number };
export type PlanCalendar = { week0: { start: IsoDate; days: number } | null; weeks: CalendarWeek[] };
