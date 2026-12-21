import { useTranslation } from 'react-i18next';

import { ChipGroup } from '../ChipGroup/ChipGroup';
import { TextField } from '../TextField/TextField';
import type { PersonalForm } from './usePersonalForm';

/** The five optional personal fields, spaced by the form around them. */
export function PersonalFields({ form }: { form: PersonalForm }) {
  const { t } = useTranslation();
  return (
    <>
      <TextField label={t('profile.name')} value={form.name} onChangeText={form.onNameChange} textContentType="name" autoComplete="name" />
      <TextField
        label={t('profile.birthYear')}
        error={form.birthYearError}
        value={form.birthYear}
        onChangeText={form.onBirthYearChange}
        keyboardType="number-pad"
        textContentType="birthdateYear"
        autoComplete="birthdate-year"
      />
      <ChipGroup label={t('profile.sex')} options={form.sexOptions} value={form.sex} onChange={form.onSexChange} />
      <TextField label={t('profile.weight')} error={form.weightError} value={form.weightKg} onChangeText={form.onWeightChange} keyboardType="decimal-pad" />
      <TextField label={t('profile.height')} error={form.heightError} value={form.heightCm} onChangeText={form.onHeightChange} keyboardType="number-pad" />
    </>
  );
}
