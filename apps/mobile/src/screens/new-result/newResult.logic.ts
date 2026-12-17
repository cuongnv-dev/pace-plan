import { formatOneDecimal, RESULT_AGE, VDOT_UPDATE, type VdotUpdate } from '@paceplan/core';
import type { TFunction } from 'i18next';

import { fromIsoDate, type FormValues } from '@/components';
import { formatFullDate } from '@/i18n/formatDate';

function outcomeNote(update: VdotUpdate, t: TFunction): string | null {
  if (update.kind === 'raise' && update.capped) return t('newResult.capped', { points: VDOT_UPDATE.maxRaise });
  if (update.kind === 'lower') return t('newResult.lower');
  if (update.kind !== 'keep') return null;
  switch (update.reason) {
    case 'tooSoon':
      return t('newResult.tooSoon', { weeks: VDOT_UPDATE.minDaysBeforeRaise / 7, date: formatFullDate(update.from) });
    case 'badConditions':
      return t('newResult.conditions');
    case 'old':
      return t('newResult.old', { weeks: RESULT_AGE.staleAfterDays / 7 });
    default:
      return t('newResult.near');
  }
}

/** The texts of what a result does to the VDOT. `shown`: the VDOT in force and the result's own. */
export function proposalView(
  update: VdotUpdate,
  shown: { from: number; result: number },
  t: TFunction,
): { title: string; notes: string[]; canApply: boolean } {
  const from = formatOneDecimal(shown.from);
  const note = outcomeNote(update, t);
  return {
    title: update.kind === 'keep' ? t('newResult.keep', { vdot: from }) : t('newResult.change', { from, to: formatOneDecimal(update.vdot) }),
    notes: [t('newResult.ownVdot', { vdot: formatOneDecimal(shown.result) }), ...(note ? [note] : [])],
    canApply: update.kind !== 'keep',
  };
}

/** The form values a link gives; anything that is not a distance choice or an ISO day is left out. */
export function initialValues({ distance = '', date = '' }: { distance?: string; date?: string }): Partial<FormValues> {
  return {
    ...(/^(5K|10K|HM|FM|custom)$/.test(distance) && { distance: distance as FormValues['distance'] }),
    ...(/^\d{4}-\d{2}-\d{2}$/.test(date) && { date: fromIsoDate(date) }),
  };
}
