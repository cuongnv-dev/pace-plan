import { Pressable } from 'react-native';

import { AppText, type AppTextProps } from '../AppText/AppText';
import { styles } from './TextLink.styles';

export type TextLinkProps = {
  label: string;
  onPress: () => void;
  /** Spoken label, when several links on the screen have the same text. */
  accessibilityLabel?: string;
  variant?: AppTextProps['variant'];
};

/** A link on its own line, or beside a row: inside a sentence its touch area would be one text line high. */
export function TextLink({ label, onPress, accessibilityLabel, variant }: TextLinkProps) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => styles.link(pressed)}>
      <AppText variant={variant} tone="link">
        {label}
      </AppText>
    </Pressable>
  );
}
