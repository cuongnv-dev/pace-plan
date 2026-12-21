import { useTranslation } from 'react-i18next';
import { FlatList, View } from 'react-native';

import { ActionBar, AppText, Button, FieldError, ListRow, ScreenHeader, Section } from '@/components';

import { spokenText } from '@/i18n/spoken.logic';

import { styles } from './PageScreen.styles';
import { usePageScreen } from './usePageScreen';

export default function PageScreen() {
  const { t } = useTranslation();
  const { title, description, sections, links, onEmail, emailError, onClose } = usePageScreen();
  return (
    <View style={styles.screen}>
      {/* A list, not a ScrollView: the licenses are long. */}
      <FlatList
        contentContainerStyle={styles.content}
        data={sections}
        keyExtractor={(section) => section.heading}
        ListHeaderComponent={<ScreenHeader title={title} description={description} />}
        renderItem={({ item }) => (
          <View style={styles.section}>
            {item.heading ? (
              <AppText variant="headline" accessibilityRole="header">
                {item.heading}
              </AppText>
            ) : null}
            <AppText accessibilityLabel={spokenText(item.body, t)}>{item.body}</AppText>
          </View>
        )}
        ListFooterComponent={
          links.length ? (
            <Section>
              {links.map((link) => (
                <ListRow key={link.label} {...link} />
              ))}
            </Section>
          ) : undefined
        }
      />
      <ActionBar>
        {emailError ? <FieldError text={emailError} /> : null}
        {onEmail ? <Button label={t('page.email')} onPress={onEmail} /> : null}
        <Button label={t('page.close')} onPress={onClose} variant="secondary" />
      </ActionBar>
    </View>
  );
}
