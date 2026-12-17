import { formatOneDecimal, RACE_DISTANCE_M, RESULT_AGE, VDOT_UPDATE, type RaceResult, type VdotUpdate } from '@paceplan/core';
import type { TFunction } from 'i18next';

import { formatDuration, RACES, type FormValues } from '@/components';
import { formatFullDate } from '@/i18n/formatDate';
import { fromIsoDate, toIsoDate } from '@/i18n/isoDate';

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
 * and, in a correction, the VDOT that comes back when the corrected result changes nothing.
 */
export function proposalView(
  update: VdotUpdate,
  shown: { from: number; result: number; back?: number },
  t: TFunction,
): { title: string; notes: string[]; canApply: boolean } {
  const from = formatOneDecimal(shown.from);
  const to = update.kind === 'keep' ? shown.back : update.vdot;
  const note = outcomeNote(update, shown.back !== undefined, t);
  return {
    title: to === undefined ? t('newResult.keep', { vdot: from }) : t('newResult.change', { from, to: formatOneDecimal(to) }),
    notes: [
      t('newResult.ownVdot', { vdot: formatOneDecimal(shown.result) }),
      ...(update.kind === 'keep' && to !== undefined ? [t('newResult.comesBack')] : []),
      ...(note ? [note] : []),
    ],
    canApply: to !== undefined,
  };
}

/** The form values a link gives; anything that is not a distance choice or a real ISO day is left out. */
export function initialValues({ distance = '', date = '' }: { distance?: string; date?: string }): Partial<FormValues> {
  const choice = [...RACES, 'custom' as const].find((d) => d === distance);
  const day = fromIsoDate(date);
  return {
    ...(choice && { distance: choice }),
    ...(toIsoDate(day) === date && { date: day }), // "2026-02-30" reads back as another day
  };
}

/** The form values that read back as exactly this saved result. */
export function resultValues({ distanceM, durationS, date }: RaceResult): FormValues {
  const distance = RACES.find((d) => RACE_DISTANCE_M[d] === distanceM) ?? 'custom';
  return {
    distance,
    // Not formatKm: it rounds to whole metres, and the form takes millimetres.
    customKm: distance === 'custom' ? String(Number((distanceM / 1000).toFixed(6))).replace('.', ',') : '',
    duration: formatDuration(durationS),
    date: fromIsoDate(date),
  };
}
