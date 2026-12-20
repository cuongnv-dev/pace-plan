import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { FieldError, ListRow, Section } from '@/components';

import { styles } from './RunList.styles';

export type RunListProps = {
  runs: { id: string; title: string; detail: string; label: string; matched: boolean; onPress: () => void }[];
  /** No tap is taken now. */
  busy: boolean;
  error: string | null;
};

/** The runs of the session's day; a tap ties one to the session, or releases the one it already has. */
export function RunList({ runs, busy, error }: RunListProps) {
  const { t } = useTranslation();
  return (
    <Section title={t('runs.ofDay')}>
      {runs.map(({ id, title, detail, label, matched, onPress }) => (
        <ListRow key={id} label={title} detail={detail} accessibilityLabel={label} selected={matched} disabled={busy} onPress={onPress} />
      ))}
      {error ? (
        <View style={styles.error}>
          <FieldError text={error} />
        </View>
      ) : null}
    </Section>
  );
}
