import { DatePicker, Host } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  datePickerStyle,
  dynamicTypeSize,
  environment,
  labelsHidden,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { AppText } from '../AppText/AppText';
import { ChipGroup } from '../ChipGroup/ChipGroup';
import { TextField } from '../TextField/TextField';
import { styles } from './ResultForm.styles';
import type { ResultFormModel } from './useResultForm';

export type ResultFormProps = { form: ResultFormModel };

/** Race result fields (distance, time, date). The submit button belongs to the screen, pinned at the bottom. */
export function ResultForm({ form }: ResultFormProps) {
  const { t } = useTranslation();
  // tint is a SwiftUI modifier, not a style or prop, so withUnistyles cannot map it; read the token here.
  const { theme } = useUnistyles();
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
      <View style={styles.dateRow}>
        {/* Visible label only; VoiceOver reads it from the picker's accessibilityLabel. */}
        <AppText tone="muted" accessible={false} importantForAccessibility="no">
          {t('form.date')}
        </AppText>
        <Host matchContents colorScheme="dark">
          <DatePicker
            testID="result-date"
            selection={form.date}
            range={{ end: form.maxDate }}
            onDateChange={form.onDateChange}
            modifiers={[
              datePickerStyle('compact'),
              labelsHidden(),
              tint(theme.color.accent),
              environment({ key: 'locale', value: 'vi_VN' }), // Vietnamese date format, whatever the device language
              accessibilityLabel(t('form.date')),
              // Native text ignores maxFontSizeMultiplier: xxxLarge (1.35x) is the largest SwiftUI size under the app's 1.5x cap.
              dynamicTypeSize({ max: 'xxxLarge' }),
            ]}
          />
        </Host>
      </View>
      {form.resultError ? (
        <AppText tone="danger">{form.resultError}</AppText>
      ) : null}
    </View>
  );
}
