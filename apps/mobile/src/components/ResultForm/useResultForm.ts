import { formatKm, RESULT_LIMITS } from '@paceplan/core';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';

import type { ChipOption } from '../ChipGroup/ChipGroup';
import {
  formatDuration,
  formatDurationInput,
  isUnchanged,
  readForm,
  type DistanceChoice,
  type FormErrors,
  type FormValues,
} from './resultForm.logic';

/**
 * Race result form state: what ResultForm shows, plus submit() for the screen's pinned button.
 * onEdit runs on every change, so the screen can drop a result computed from older inputs.
 */
export function useResultForm({ onEdit }: { onEdit?: () => void } = {}) {
  const { t } = useTranslation();
  const [values, setValues] = useState<FormValues>(() => ({ distance: '5K', customKm: '', duration: '', date: new Date() }));
  const [errors, setErrors] = useState<FormErrors>({});

  // Latest written values: fast typing fires several changes before a re-render, so `values` can be stale.
  const latest = useRef(values);
  const edit = (update: (v: FormValues) => Partial<FormValues>) => {
    const patch = update(latest.current);
    // iOS re-sends the unchanged text on blur (the Tính tap): not an edit, keep the result and errors.
    if (isUnchanged(latest.current, patch)) return;
    latest.current = { ...latest.current, ...patch };
    setValues(latest.current);
    setErrors({});
    onEdit?.();
  };

  const distanceOptions: ChipOption<DistanceChoice>[] = [
    { value: '5K', label: '5K' },
    { value: '10K', label: '10K' },
    { value: 'HM', label: 'HM' },
    { value: 'FM', label: 'FM' },
    { value: 'custom', label: t('form.custom') },
  ];
  const kmRange = { minKm: formatKm(RESULT_LIMITS.minDistanceM), maxKm: formatKm(RESULT_LIMITS.maxDistanceM) };
  const durationRange = { min: formatDuration(RESULT_LIMITS.minDurationS), max: formatDuration(RESULT_LIMITS.maxDurationS) };

  /** Validates; returns the result to compute from, or null after showing the errors. */
  const submit = () => {
    const read = readForm(values, new Date());
    if (read.ok) {
      setErrors({});
      return read;
    }
    setErrors(read.errors);
    // Field errors are announced by TextField; the result-level one is announced here.
    if (read.errors.result) AccessibilityInfo.announceForAccessibility(t(`errors.${read.errors.result}`));
    return null;
  };

  const form = {
    distanceOptions,
    distance: values.distance,
    onDistanceChange: (distance: DistanceChoice) => edit(() => ({ distance })),
    showCustomKm: values.distance === 'custom',
    customKm: values.customKm,
    onCustomKmChange: (customKm: string) => edit(() => ({ customKm })),
    duration: values.duration,
    onDurationChange: (text: string) => edit((v) => ({ duration: formatDurationInput(text, v.duration) })),
    date: values.date,
    maxDate: new Date(),
    onDateChange: (date: Date) => edit(() => ({ date })),
    distanceError: errors.distance && t(`errors.${errors.distance}`, kmRange),
    durationError: errors.duration && t(`errors.${errors.duration}`, durationRange),
    resultError: errors.result && t(`errors.${errors.result}`),
  };
  return { form, submit };
}

export type ResultFormModel = ReturnType<typeof useResultForm>['form'];
