import { DatePicker, Host } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  datePickerStyle,
  dynamicTypeSize,
  environment,
  labelsHidden,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { AppText } from '../AppText/AppText';
import { FieldError } from '../FieldError/FieldError';
import { styles } from './DateField.styles';

export type DateFieldProps = {
  label: string;
  testID: string;
  value: Date;
  /** Days outside min..max cannot be picked. */
  min?: Date;
  max?: Date;
  onChange: (date: Date) => void;
  error?: string;
};

/** A labelled date row with the native compact picker. */
export function DateField({ label, testID, value, min, max, onChange, error }: DateFieldProps) {
  // tint is a SwiftUI modifier, not a style or prop, so withUnistyles cannot map it; read the token here.
  const { theme } = useUnistyles();
  // The picker compares times and keeps the hour of `value`, so the last day must be allowed to its end.
  const end = max && new Date(max.getFullYear(), max.getMonth(), max.getDate(), 23, 59, 59, 999);
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        {/* Visible label only; VoiceOver reads it from the picker's accessibilityLabel. */}
        <AppText tone="muted" accessible={false} importantForAccessibility="no">
          {label}
        </AppText>
        {/* React Native places this view; without ignoreSafeArea SwiftUI pushes the picker out of its row under the notch. */}
        <Host matchContents colorScheme="dark" ignoreSafeArea="all">
          <DatePicker
            testID={testID}
            selection={value}
            range={{ start: min, end }}
            onDateChange={onChange}
            modifiers={[
              datePickerStyle('compact'),
              labelsHidden(),
              tint(theme.color.accent),
              environment({ key: 'locale', value: 'vi_VN' }), // Vietnamese date format, whatever the device language
              accessibilityLabel(error ? `${label}, ${error}` : label),
              // Native text ignores maxFontSizeMultiplier: xxxLarge (1.35x) is the largest SwiftUI size under the app's 1.5x cap.
              dynamicTypeSize({ max: 'xxxLarge' }),
            ]}
          />
        </Host>
      </View>
      {error ? <FieldError text={error} /> : null}
    </View>
  );
}
