import { Image, Pressable } from 'react-native';

import { AppText } from '@/components';

// The official G (signin-assets.zip, iOS dark, cropped to the 20pt glyph); Google forbids resizing or recoloring it.
import G from '../../../../assets/images/google-g.png';

import { styles } from './GoogleButton.styles';

type GoogleButtonProps = { label: string; onPress: () => void; disabled?: boolean };

/** Google's dark "Continue with Google" button, per its branding guidelines. */
export function GoogleButton({ label, onPress, disabled = false }: GoogleButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => styles.button(pressed, disabled)}
    >
      <Image source={G} style={styles.logo} accessibilityElementsHidden importantForAccessibility="no" />
      <AppText variant="headline" tone="onGoogle">
        {label}
      </AppText>
    </Pressable>
  );
}
