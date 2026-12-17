import { pacesForVdot, type IsoDate, type Week, type ZonePaces } from '@paceplan/core';

import type { PlanData } from './planApi';

/**
 * Paces of a session: the VDOT in force on its date (the first entry if the date is before all of them), moved by the
 * week's offset from the plan's VDOT, since a block may train below it (spec 7.3, 7.5). Paces are never stored.
 */
export function sessionPaces(data: PlanData, week: Week, date: IsoDate): ZonePaces | null {
  if (!data.active) return null;
  const { vdotHistory } = data;
  const base = (vdotHistory.find((e) => e.appliedOn <= date) ?? vdotHistory.at(-1))?.vdot ?? data.active.input.vdot;
  return pacesForVdot(base + (week.vdot === undefined ? 0 : week.vdot - data.active.input.vdot));
}
