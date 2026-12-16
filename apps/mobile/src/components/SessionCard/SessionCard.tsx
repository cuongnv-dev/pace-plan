import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '../AppText/AppText';
import { ListRow } from '../ListRow/ListRow';
import { Section } from '../Section/Section';
import { ZoneBadge } from '../ZoneBadge/ZoneBadge';
import { styles } from './SessionCard.styles';
import { lineBlocks, lineLabel, spokenLine, type SessionLine } from './sessionCard.logic';

export type SessionCardProps = { title: string; date: string; km: string; tags: string[]; lines: SessionLine[] };

/** One session: what it is, then a row per step with its target pace; a repeated block is grouped under its label. */
export function SessionCard({ title, date, km, tags, lines }: SessionCardProps) {
  const { t } = useTranslation();
  const row = (line: SessionLine, key: number) => (
    <ListRow
      key={key}
      leading={line.zone === 'W' ? <View style={styles.noBadge} /> : line.zone === 'race' ? null : <ZoneBadge zone={line.zone} />}
      label={lineLabel(line, t).replace(/ (?=(k?m|phút|giây)\b)/g, '\u00a0')} // a number and its unit stay on one line
      detail={line.name ?? undefined}
      value={line.pace ?? undefined}
      accessibilityLabel={spokenLine(line, t)}
    />
  );
  return (
    <Section>
      <View accessible accessibilityRole="header" accessibilityLabel={[title, date, km, ...tags].join(', ')} style={styles.header}>
        <AppText variant="caption" tone="muted">
          {date}
        </AppText>
        <AppText variant="headline">{title}</AppText>
        <AppText variant="unit">{km}</AppText>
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
      {lineBlocks(lines).map((block, i) => {
        const { times } = block[0];
        if (!times) return row(block[0], i);
        return (
          <View key={i} testID="session-block" style={styles.block}>
            <View style={styles.blockLabel}>
              <AppText variant="caption" tone="muted" accessibilityLabel={t('session.spokenRepeat', { times, lines: block.length })}>
                {t('session.repeat', { times })}
              </AppText>
            </View>
            <View style={styles.blockLines}>{block.map(row)}</View>
          </View>
        );
      })}
    </Section>
  );
}
