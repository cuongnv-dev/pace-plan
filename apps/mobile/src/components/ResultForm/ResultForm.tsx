import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ChipGroup } from '../ChipGroup/ChipGroup';
import { DateField } from '../DateField/DateField';
import { TextField } from '../TextField/TextField';
import { styles } from './ResultForm.styles';
import type { ResultFormModel } from './useResultForm';

export type ResultFormProps = { form: ResultFormModel };

/** Race result fields (distance, time, date). The screen pins the submit button at the bottom, with `form.resultError` above it. */
export function ResultForm({ form }: ResultFormProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.form}>
      <ChipGroup label={t('form.distance')} options={form.distanceOptions} value={form.distance} onChange={form.onDistanceChange} />
      {form.showCustomKm ? (
        <TextField
          label={t('form.customKm')}
          hint={t('form.customKmHint')}
          error={form.distanceError}
          value={form.customKm}
          onChangeText={form.onCustomKmChange}
          keyboardType="decimal-pad"
        />
      ) : null}
      <TextField
        label={t('form.duration')}
        hint={t('form.durationHint')}
        error={form.durationError}
        value={form.duration}
        onChangeText={form.onDurationChange}
        keyboardType="number-pad"
      />
      <DateField label={t('form.date')} testID="result-date" value={form.date} max={form.maxDate} onChange={form.onDateChange} />
    </View>
  );
}
