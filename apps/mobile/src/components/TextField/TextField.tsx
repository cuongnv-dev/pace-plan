import { useEffect, useState, type ComponentProps } from 'react';
import { AccessibilityInfo, TextInput, View, type TextInputProps } from 'react-native';
import { withUnistyles } from 'react-native-unistyles';

import { maxFontScale } from '@/theme/themes';

import { AppText } from '../AppText/AppText';
import { styles } from './TextField.styles';

// Non-style prop from the theme: placeholder uses textMuted (4.5:1 on surface, checked in themes.test.ts).
const ThemedTextInput = withUnistyles(TextInput, (theme) => ({ placeholderTextColor: theme.color.textMuted }));

export type TextFieldProps = Pick<
  TextInputProps,
  | 'value'
  | 'onChangeText'
  | 'placeholder'
  | 'keyboardType'
  | 'inputMode'
  | 'autoComplete'
  | 'returnKeyType'
  | 'onSubmitEditing'
  | 'editable'
> & {
  label: string;
  hint?: string;
  /** Shown in place of the hint, read with the label and announced when it appears. */
  error?: string;
  ref?: ComponentProps<typeof ThemedTextInput>['ref'];
};

export function TextField({ label, hint, error, ref, ...inputProps }: TextFieldProps) {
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
        ref={ref}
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
