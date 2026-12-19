import { Pressable } from 'react-native';

import { AppText } from '../AppText/AppText';
import { styles } from './Button.styles';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
};

const TONES = { primary: 'onAccent', secondary: undefined, danger: 'danger' } as const;

export function Button({ label, onPress, variant = 'primary', disabled = false }: ButtonProps) {
  const s = styles.useVariants({ variant, disabled }); // Metro integration: use the returned styles
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => s.button(pressed)}
    >
      <AppText variant="headline" tone={TONES[variant]}>
        {label}
      </AppText>
    </Pressable>
  );
}
