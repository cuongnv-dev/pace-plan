import { SymbolView } from 'expo-symbols';
import { Pressable, View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { AppText } from '../AppText/AppText';
import { styles } from './Checkbox.styles';

export type CheckboxProps = { label: string; checked: boolean; onPress: () => void };

/** A checkbox with its text; the whole row is the touch target. */
export function Checkbox({ label, checked, onPress }: CheckboxProps) {
  const { theme } = useUnistyles(); // the symbol takes a color prop, not a style
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked }} onPress={onPress} style={({ pressed }) => styles.row(pressed)}>
      <View style={styles.box(checked)}>{checked ? <SymbolView name="checkmark" size={16} weight="bold" tintColor={theme.color.onAccent} /> : null}</View>
      <View style={styles.label}>
        <AppText>{label}</AppText>
      </View>
    </Pressable>
  );
}
