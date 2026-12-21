import Constants from 'expo-constants';
import { openURL } from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useSession } from '@/auth/SessionProvider';
import { CONTACT } from '@/content/contact';
import { PAGES, type PageName } from '@/content/pages';
import { formatFullDate } from '@/i18n/formatDate';
import { spokenText } from '@/i18n/spoken.logic';

/** Reading screen: the page named in the route, or none when the name is unknown. */
export function usePageScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { session } = useSession();
  const { name } = useLocalSearchParams<{ name: string }>();
  const [emailError, setEmailError] = useState<string | null>(null);
  const page = Object.hasOwn(PAGES, name) ? PAGES[name as PageName] : null;
  const { email } = CONTACT;

  const description = () => {
    if (name === 'about') return t('page.version', { version: Constants.expoConfig?.version ?? '' });
    return page?.updated && t('page.updated', { date: formatFullDate(page.updated) });
  };

  return {
    title: page?.title ?? t('page.notFound'),
    description: description(),
    sections: (page?.sections ?? []).map((section) => ({ ...section, spokenBody: spokenText(section.body, t) })),
    links: (page?.links ?? []).map((link) => ({
      label: PAGES[link].title,
      onPress: () => router.navigate(`/page/${link}`), // not push: a double tap must not open it twice
    })),
    onEmail:
      name === 'about' && email
        ? () => {
            setEmailError(null);
            openURL(`mailto:${email}`).catch(() => setEmailError(t('page.emailFailed', { email })));
          }
        : undefined,
    emailError,
    // Opened from a link there is nothing to go back to.
    // '/' is behind a guard that is closed when signed in, and a route behind a closed guard is ignored.
    onClose: () => (router.canGoBack() ? router.back() : router.replace(session ? '/today' : '/')),
  };
}
