import { useEffect, useState } from 'react';
import { AccessibilityInfo, TextInput, View, type TextInputProps } from 'react-native';
import { withUnistyles } from 'react-native-unistyles';

import { maxFontScale } from '@/theme/themes';

import { AppText } from '../AppText/AppText';
import { styles } from './TextField.styles';

// Non-style props from the theme: placeholder uses textMuted (4.5:1 on surface, checked in themes.test.ts); the cursor is iOS blue outside the tabs without selectionColor.
const ThemedTextInput = withUnistyles(TextInput, (theme) => ({ placeholderTextColor: theme.color.textMuted, selectionColor: theme.color.accent }));

export type TextFieldProps = Pick<TextInputProps, 'value' | 'onChangeText' | 'keyboardType'> & {
  label: string;
  hint?: string;
  /** Shown in place of the hint, read with the label and announced when it appears. */
  error?: string;
};

export function TextField({ label, hint, error, ...inputProps }: TextFieldProps) {
  const [focused, setFocused] = useState(false); // UI-only state
  const s = styles.useVariants({ focused, invalid: Boolean(error) }); // Metro integration: use the returned styles

  // iOS has no live regions: announce a new error explicitly.
  useEffect(() => {
    if (error) AccessibilityInfo.announceForAccessibility(error);
  }, [error]);

  const help = error ?? hint;
  return (
    <View style={s.container}>
      {/* Visible label only; VoiceOver reads it from the input. */}
      <AppText variant="caption" tone="muted" accessible={false} importantForAccessibility="no">
        {label}
      </AppText>
      <ThemedTextInput
        {...inputProps}
        maxFontSizeMultiplier={maxFontScale}
        accessibilityLabel={error ? `${label}, ${error}` : label}
        accessibilityHint={error ? undefined : hint}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={s.input}
      />
      {help ? (
        <AppText variant="caption" tone={error ? 'danger' : 'muted'} accessible={false} importantForAccessibility="no">
          {help}
        </AppText>
      ) : null}
    </View>
  );
}
