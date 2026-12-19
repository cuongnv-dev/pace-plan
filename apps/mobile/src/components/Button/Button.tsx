import { ActivityIndicator, Pressable } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { AppText } from '../AppText/AppText';
import { styles } from './Button.styles';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  /** The action runs: a spinner at the left edge, no presses. */
  loading?: boolean;
};

const TONES = { primary: 'onAccent', secondary: undefined, danger: 'danger' } as const;
const SPINNERS = { primary: 'onAccent', secondary: 'text', danger: 'danger' } as const;

export function Button({ label, onPress, variant = 'primary', disabled = false, loading = false }: ButtonProps) {
  const { theme } = useUnistyles(); // the spinner takes a color prop, not a style
  const s = styles.useVariants({ variant, disabled: disabled && !loading }); // Metro integration: use the returned styles
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => s.button(pressed)}
    >
      {loading ? <ActivityIndicator color={theme.color[SPINNERS[variant]]} style={s.spinner} /> : null}
      <AppText variant="headline" tone={TONES[variant]}>
        {label}
      </AppText>
    </Pressable>
  );
}
