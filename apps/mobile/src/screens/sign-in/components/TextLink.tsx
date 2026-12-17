import { Pressable } from 'react-native';

import { AppText } from '@/components';

import { styles } from './TextLink.styles';

/** A link on its own line: inside a sentence its touch area would be one text line high. */
export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={({ pressed }) => styles.link(pressed)}>
      <AppText tone="link">{label}</AppText>
    </Pressable>
  );
}
