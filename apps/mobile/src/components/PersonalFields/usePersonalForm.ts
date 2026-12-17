import { useTranslation } from 'react-i18next';

import type { useFormState } from '@/hooks/useFormState';

import type { ChipOption } from '../ChipGroup/ChipGroup';
import { toIsoDate } from '../ResultForm/resultForm.logic';
import { birthYearRange, PERSONAL_LIMITS, type PersonalErrors, type PersonalValues } from './personal.logic';

type Sex = 'male' | 'female' | 'none';

/** Form model of the five personal fields, over the form state of the screen that holds them. */
export function usePersonalForm(
  { values, edit, showsError }: Pick<ReturnType<typeof useFormState<PersonalValues>>, 'values' | 'edit' | 'showsError'>,
  errors: PersonalErrors,
) {
  const { t } = useTranslation();
  const sexOptions: ChipOption<Sex>[] = [
    { value: 'male', label: t('profile.male') },
    { value: 'female', label: t('profile.female') },
    { value: 'none', label: t('profile.noSex') },
  ];
  return {
    name: values.name,
    onNameChange: (name: string) => edit({ name }, 'name'),
    birthYear: values.birthYear,
    birthYearError: errors.birthYear && showsError('birthYear') ? t('errors.birthYear', birthYearRange(toIsoDate(new Date()))) : undefined,
    onBirthYearChange: (birthYear: string) => edit({ birthYear }, 'birthYear'),
    sexOptions,
    sex: (values.sex ?? 'none') as Sex,
    onSexChange: (sex: Sex) => edit({ sex: sex === 'none' ? null : sex }),
    weightKg: values.weightKg,
    weightError: errors.weightKg && showsError('weightKg') ? t('errors.weight', PERSONAL_LIMITS.weightKg) : undefined,
    onWeightChange: (weightKg: string) => edit({ weightKg }, 'weightKg'),
    heightCm: values.heightCm,
    heightError: errors.heightCm && showsError('heightCm') ? t('errors.height', PERSONAL_LIMITS.heightCm) : undefined,
    onHeightChange: (heightCm: string) => edit({ heightCm }, 'heightCm'),
  };
}

export type PersonalForm = ReturnType<typeof usePersonalForm>;
