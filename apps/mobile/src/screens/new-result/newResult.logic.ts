import { formatOneDecimal, RESULT_AGE, VDOT_UPDATE, type VdotUpdate } from '@paceplan/core';
import type { TFunction } from 'i18next';

import { RACES, type FormValues } from '@/components';
import { formatFullDate } from '@/i18n/formatDate';
import { readIsoDate } from '@/i18n/isoDate';

function outcomeNote(update: VdotUpdate, correcting: boolean, t: TFunction): string | null {
  if (update.kind === 'raise' && update.capped) return t('newResult.capped', { points: VDOT_UPDATE.maxRaise });
  if (update.kind === 'lower') return t('newResult.lower');
  if (update.kind !== 'keep') return null;
  switch (update.reason) {
    case 'tooSoon':
      if (correcting) return t('newResult.tooSoonBefore', { weeks: VDOT_UPDATE.minDaysBeforeRaise / 7 });
      return t('newResult.tooSoon', { weeks: VDOT_UPDATE.minDaysBeforeRaise / 7, date: formatFullDate(update.from) });
    case 'badConditions':
      return t('newResult.conditions');
    case 'old':
      return t(correcting ? 'newResult.oldBefore' : 'newResult.old', { weeks: RESULT_AGE.staleAfterDays / 7 });
    default:
      return t(correcting ? 'newResult.nearBefore' : 'newResult.near');
  }
}

/**
 * The texts of what a result does to the VDOT. `shown`: the VDOT in force (in a correction the wrong one), the result's own,
 * and, in a correction, the VDOT that comes back when the corrected result changes nothing (`back`) and the one that the
 * plan still being run was made with (`plan`): its distances do not follow a new VDOT. `canRemake`: its race is far enough
 * away for a new plan.
 */
export function proposalView(
  update: VdotUpdate,
  shown: { from: number; result: number; back?: number; plan?: { vdot: number; canRemake: boolean } },
  t: TFunction,
): { title: string; notes: string[]; canApply: boolean; zonesTitle?: string } {
  const from = formatOneDecimal(shown.from);
  const to = update.kind === 'keep' ? shown.back : update.vdot;
  const planOutdated = shown.plan !== undefined && to !== undefined && to !== shown.from && to !== shown.plan.vdot;
  const own = formatOneDecimal(shown.result);
  const note = outcomeNote(update, shown.back !== undefined, t);
  const changeTitle = () => {
    if (to === undefined) return t('newResult.keep', { vdot: from });
    if (to === shown.from) return t('newResult.unchanged', { to: from });
    return t('newResult.change', { from, to: formatOneDecimal(to) });
  };
  return {
    title: changeTitle(),
    notes: [
      t('newResult.ownVdot', { vdot: own }),
      ...(update.kind === 'keep' && to !== undefined ? [t('newResult.comesBack')] : []),
      ...(note ? [note] : []),
      ...(planOutdated ? [[t('newResult.planOutdated'), ...(shown.plan?.canRemake ? [t('newResult.planRemake')] : [])].join(' ')] : []),
    ],
    canApply: to !== undefined,
    // The table then shows the paces of the result, not the runner's.
    ...(to === undefined && { zonesTitle: t('newResult.zonesNotApplied', { vdot: own }) }),
  };
}

/** The form values a link gives; anything that is not a distance choice or a real ISO day is left out. */
export function initialValues({ distance, date }: { distance?: string | string[]; date?: string | string[] }): Partial<FormValues> {
  const choice = [...RACES, 'custom' as const].find((d) => d === distance);
  const day = readIsoDate(date); // a parameter given twice comes as a list
  return {
    ...(choice && { distance: choice }),
    ...(day && { date: day }),
  };
}
