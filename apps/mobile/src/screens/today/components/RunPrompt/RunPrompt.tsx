import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, FieldError, ListRow, Section } from '@/components';

import { styles } from './RunPrompt.styles';

export type RunPromptProps = {
  run: { title: string; detail: string; label: string };
  session: { title: string; date: string };
  onConfirm: () => void;
  onReject: () => void;
  /** Only when more than one run waits for an answer. */
  confirmAll: { label: string; onPress: () => void } | null;
  /** No answer is taken now. */
  busy: boolean;
  /** The button whose answer is being saved. */
  saving: 'confirm' | 'reject' | 'confirmAll' | null;
  error: string | null;
};

/** Asks whether a synced run was the session of its day. Its buttons are in the card: the ActionBar is for the screen's own action. */
export function RunPrompt({ run, session, onConfirm, onReject, confirmAll, busy, saving, error }: RunPromptProps) {
  const { t } = useTranslation();
  return (
    <Section title={t('runs.new')}>
      <ListRow label={run.title} detail={run.detail} accessibilityLabel={run.label} />
      <ListRow label={session.title} detail={session.date} accessibilityLabel={`${session.title}, ${session.date}`} />
      <View style={styles.actions}>
        {error ? <FieldError text={error} /> : null}
        <Button label={t('runs.confirm')} onPress={onConfirm} disabled={busy} loading={saving === 'confirm'} />
        <Button label={t('runs.reject')} onPress={onReject} variant="secondary" disabled={busy} loading={saving === 'reject'} />
        {confirmAll ? <Button {...confirmAll} variant="secondary" disabled={busy} loading={saving === 'confirmAll'} /> : null}
      </View>
    </Section>
  );
}
