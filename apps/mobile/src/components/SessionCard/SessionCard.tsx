import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { spokenText } from '@/i18n/spoken.logic';

import { AppText } from '../AppText/AppText';
import { ListRow } from '../ListRow/ListRow';
import { Section } from '../Section/Section';
import { ZoneBadge } from '../ZoneBadge/ZoneBadge';
import { styles } from './SessionCard.styles';
import { lineBlocks, lineLabel, spokenLine, type SessionLine, type SessionPart } from './sessionCard.logic';

export type SessionCardProps = {
  title: string;
  date: string;
  km: string;
  time: string | null;
  tags: string[];
  parts: SessionPart[];
  /** Makes the whole card a button, with a chevron. */
  onPress?: () => void;
};

/** A number and its unit stay on one line. */
const glue = (text: string) => text.replace(/ (?=(k?m|phút|giây)\b)/g, '\u00a0');

/** One session: what it is, then its parts, a row per step with its target pace and its recovery; a repeated block is grouped under its label. */
export function SessionCard({ title, date, km, time, tags, parts, onPress }: SessionCardProps) {
  const { t } = useTranslation();
  const { theme } = useUnistyles(); // the symbol takes a color prop, not a style
  const row = (line: SessionLine, key: string | number) => (
    <ListRow
      key={key}
      leading={line.zone === 'W' ? <View style={styles.noBadge} /> : line.zone === 'race' ? null : <ZoneBadge zone={line.zone} />}
      label={glue(lineLabel(line, t))}
      detail={[line.name, line.rest && glue(line.rest)].filter(Boolean).join('\n') || undefined}
      value={line.pace ?? undefined}
      accessibilityLabel={spokenLine(line, t)}
    />
  );
  const card = (
    <Section>
      <View
        accessible
        accessibilityRole={onPress ? 'button' : 'header'}
        accessibilityLabel={spokenText([title, date, km, ...(time ? [time] : []), ...tags].join(', '), t)}
        style={styles.header}
      >
        <View style={styles.headerText}>
          <AppText variant="caption" tone="muted">
            {date}
          </AppText>
          <AppText variant="headline">{title}</AppText>
          <AppText variant="unit">{km}</AppText>
          {time ? (
            <AppText variant="caption" tone="muted">
              {glue(time)}
            </AppText>
          ) : null}
          {tags.length ? (
            <View style={styles.tags}>
              {tags.map((tag) => (
                <View key={tag} style={styles.tag}>
                  <AppText variant="caption">{tag}</AppText>
                </View>
              ))}
            </View>
          ) : null}
        </View>
        {onPress ? <SymbolView name="chevron.right" size={16} tintColor={theme.color.textMuted} /> : null}
      </View>
      {parts.flatMap((part, p) => [
        part.title ? (
          <View key={`title-${p}`} style={styles.partTitle}>
            <AppText variant="caption" tone="muted" accessibilityRole="header">
              {part.title}
            </AppText>
          </View>
        ) : null,
        ...lineBlocks(part.lines).map((block, i) => {
          const key = `${p}-${i}`;
          const { times } = block[0];
          if (!times) return row(block[0], key);
          return (
            <View key={key} testID="session-block" style={styles.block}>
              <View style={styles.blockLabel}>
                <AppText variant="caption" tone="muted" accessibilityLabel={t('session.spokenRepeat', { times, lines: block.length })}>
                  {t('session.repeat', { times })}
                </AppText>
              </View>
              <View style={styles.blockLines}>{block.map(row)}</View>
            </View>
          );
        }),
      ])}
    </Section>
  );
  if (!onPress) return card;
  // Not one element for VoiceOver: each line is still read on its own, and the first one is the button.
  return (
    <Pressable accessible={false} onPress={onPress} style={({ pressed }) => styles.pressable(pressed)}>
      {card}
    </Pressable>
  );
}
