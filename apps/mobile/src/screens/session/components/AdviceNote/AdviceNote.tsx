import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { AppText, Section } from '@/components';

import { styles } from './AdviceNote.styles';

export type AdviceNoteProps = { items: { name: string; text: string }[]; open: boolean; onToggle: () => void };

/** The book's advice for a session, closed until the runner opens it. */
export function AdviceNote({ items, open, onToggle }: AdviceNoteProps) {
  const { t } = useTranslation();
  const { theme } = useUnistyles(); // the symbol takes a color prop, not a style
  return (
    <Section>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('session.advice.title')}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={({ pressed }) => styles.toggle(pressed)}
      >
        <View style={styles.title}>
          <AppText>{t('session.advice.title')}</AppText>
        </View>
        <SymbolView name={open ? 'chevron.up' : 'chevron.down'} size={16} tintColor={theme.color.textMuted} />
      </Pressable>
      {open
        ? items.map(({ name, text }) => (
            <View key={name} accessible style={styles.item}>
              <AppText variant="caption" tone="muted">
                {name}
              </AppText>
              <AppText>{text}</AppText>
            </View>
          ))
        : null}
    </Section>
  );
}
