import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText, FieldError, ListRow, Section, TextLink } from '@/components';

import { styles } from './RunList.styles';

export type RunListProps = {
  runs: {
    id: string;
    title: string;
    detail: string;
    label: string;
    /** Missing when the run cannot be picked. */
    onPress?: () => void;
    /** On a day with a session: whether it has this run; a tap changes that. */
    selected?: boolean;
    /** The way to the run itself, where a tap on the row does not open it. */
    details?: { label: string; onPress: () => void };
  }[];
  /** What a tap does, while no run is tied to the session. */
  hint: string | null;
  /** No choice is taken now. */
  busy: boolean;
  error: string | null;
};

/** The runs of a day. With a session, a tap ties one to it, or releases the one it already has; a run picked for an earlier plan is only shown. Without a session, a tap opens the run. */
export function RunList({ runs, hint, busy, error }: RunListProps) {
  const { t } = useTranslation();
  return (
    <Section title={t('runs.ofDay')}>
      {runs.map(({ id, title, detail, label, selected, onPress, details }) => (
        <View key={id} style={styles.run}>
          <View style={styles.choice}>
            <ListRow label={title} detail={detail} accessibilityLabel={label} selected={selected} disabled={busy && selected !== undefined} onPress={onPress} />
          </View>
          {details ? (
            <View style={styles.details}>
              <TextLink label={t('runs.details')} accessibilityLabel={details.label} variant="caption" onPress={details.onPress} />
            </View>
          ) : null}
        </View>
      ))}
      {hint ? (
        <View style={styles.note}>
          <AppText variant="caption" tone="muted">
            {hint}
          </AppText>
        </View>
      ) : null}
      {error ? (
        <View style={styles.note}>
          <FieldError text={error} />
        </View>
      ) : null}
    </Section>
  );
}
