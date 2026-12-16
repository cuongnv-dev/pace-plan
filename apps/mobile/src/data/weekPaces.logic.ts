import { pacesForVdot, type PlanInput, type Week, type ZonePaces } from '@paceplan/core';

/** Paces of a plan week: a block may train below the current VDOT (spec 7.3), so the week's own VDOT wins. */
export const weekPaces = (week: Week, currentVdot: number | null | undefined, input: PlanInput): ZonePaces =>
  pacesForVdot(week.vdot ?? currentVdot ?? input.vdot);
