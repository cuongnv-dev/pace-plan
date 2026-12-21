import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { FieldError, ListRow, Section, TextLink } from '@/components';

import { styles } from './RunList.styles';

export type RunListProps = {
  runs: {
    id: string;
    title: string;
    detail: string;
    label: string;
    onPress: () => void;
    /** On a day with a session: whether it has this run (a tap changes that), and the way to the run itself. */
    choice?: { matched: boolean; detailsLabel: string; onDetails: () => void };
  }[];
  /** No choice is taken now. */
  busy: boolean;
  error: string | null;
};

/** The runs of a day. With a session, a tap ties one to it, or releases the one it already has; without one, a tap opens the run. */
export function RunList({ runs, busy, error }: RunListProps) {
  const { t } = useTranslation();
  return (
    <Section title={t('runs.ofDay')}>
      {runs.map(({ id, title, detail, label, onPress, choice }) =>
        choice ? (
          <View key={id} style={styles.run}>
            <View style={styles.choice}>
              <ListRow label={title} detail={detail} accessibilityLabel={label} selected={choice.matched} disabled={busy} onPress={onPress} />
            </View>
            <View style={styles.details}>
              <TextLink label={t('runs.details')} accessibilityLabel={choice.detailsLabel} variant="caption" onPress={choice.onDetails} />
            </View>
          </View>
        ) : (
          <ListRow key={id} label={title} detail={detail} accessibilityLabel={label} onPress={onPress} />
        ),
      )}
      {error ? (
        <View style={styles.error}>
          <FieldError text={error} />
        </View>
      ) : null}
    </Section>
  );
}
