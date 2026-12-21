import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ActionBar, AppText, Button, Checkbox, FieldError, ListRow, ScreenHeader, Section } from '@/components';

import { styles } from './PlanReviewScreen.styles';
import { usePlanReviewScreen } from './usePlanReviewScreen';

export default function PlanReviewScreen() {
  const { t } = useTranslation();
  const { view, accepted, onToggleAccepted, saving, error, onCreate, onEdit, health } = usePlanReviewScreen();
  return (
    <View style={styles.screen}>
      {/* Leaving mid-save would let a second save start from the same draft. */}
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      {view ? (
        <>
          <ScrollView contentContainerStyle={styles.content}>
            <ScreenHeader title={t('planReview.title')} />
            <View style={styles.card}>
              {view.name ? <AppText variant="headline">{view.name}</AppText> : null}
              <AppText>{view.summary}</AppText>
              <AppText accessibilityLabel={view.spokenGoal}>{view.goal}</AppText>
            </View>
            {view.warnings.length ? (
              <View style={styles.warnings}>
                {view.warnings.map((text) => (
                  <AppText key={text} tone="warning">
                    {text}
                  </AppText>
                ))}
              </View>
            ) : null}
            <Checkbox label={t('planReview.disclaimer')} checked={accepted} onPress={onToggleAccepted} />
            <Section>
              <ListRow {...health} />
            </Section>
          </ScrollView>
          <ActionBar>
            {error ? <FieldError text={error} /> : null}
            <Button label={t('planReview.create')} onPress={onCreate} disabled={!accepted} loading={saving} />
            <Button label={t('planReview.edit')} onPress={onEdit} variant="secondary" disabled={saving} />
          </ActionBar>
        </>
      ) : null}
    </View>
  );
}
