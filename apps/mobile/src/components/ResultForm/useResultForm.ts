import { RESULT_LIMITS } from '@paceplan/core';
import { useTranslation } from 'react-i18next';

import { useFormState } from '@/hooks/useFormState';
import { useToday } from '@/hooks/useToday';
import { fromIsoDate } from '@/i18n/isoDate';

import type { ChipOption } from '../ChipGroup/ChipGroup';
import {
  formatDuration,
  formatDurationInput,
  RACES,
  readForm,
  resultKmRange,
  type DistanceChoice,
  type FormErrors,
  type FormValues,
} from './resultForm.logic';

/**
 * Race result form state: what ResultForm shows, plus valid and submit() for the screen's pinned button.
 * onEdit runs on every change, so the screen can drop a result computed from older inputs. `initial` fills fields at the start;
 * `maxDate` is the last race day to pick (today when left out).
 */
export function useResultForm({ onEdit, initial, maxDate }: { onEdit?: () => void; initial?: Partial<FormValues>; maxDate?: Date } = {}) {
  const { t } = useTranslation();
  const today = fromIsoDate(useToday()); // not new Date(): the React Compiler would keep the first one
  const { values, getValues, edit, showsError } = useFormState<FormValues>(
    () => ({ distance: '5K', customKm: '', duration: '', date: today, ...initial }),
    onEdit,
  );
  const read = readForm(values, today);
  const errors: FormErrors = read.ok ? {} : read.errors;

  const distanceOptions: ChipOption<DistanceChoice>[] = [
    ...RACES.map((race) => ({ value: race, label: race, ...(race === 'HM' && { spoken: t('plan.hm') }), ...(race === 'FM' && { spoken: t('pace.marathon') }) })),
    { value: 'custom', label: t('form.custom') },
  ];
  const kmRange = resultKmRange();
  const durationRange = { min: formatDuration(RESULT_LIMITS.minDurationS), max: formatDuration(RESULT_LIMITS.maxDurationS) };

  /** The result to compute from, read again from the latest values; null when the form is not valid. */
  const submit = () => {
    const latest = readForm(getValues(), new Date());
    return latest.ok ? latest : null;
  };

  const form = {
    distanceOptions,
    distance: values.distance,
    onDistanceChange: (distance: DistanceChoice) => edit({ distance }),
    showCustomKm: values.distance === 'custom',
    customKm: values.customKm,
    onCustomKmChange: (customKm: string) => edit({ customKm }, 'customKm'),
    duration: values.duration,
    onDurationChange: (text: string) => edit({ duration: formatDurationInput(text, getValues().duration) }, 'duration'),
    date: values.date,
    maxDate: maxDate ?? today,
    onDateChange: (date: Date) => edit({ date }),
    distanceError: errors.distance && showsError('customKm') ? t(`errors.${errors.distance}`, kmRange) : undefined,
    durationError: errors.duration && showsError('duration') ? t(`errors.${errors.duration}`, durationRange) : undefined,
    resultError: errors.result && showsError('duration', 'customKm') ? t(`errors.${errors.result}`) : undefined,
  };
  return { form, valid: read.ok, submit };
}

export type ResultFormModel = ReturnType<typeof useResultForm>['form'];
