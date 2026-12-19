import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ScrollViewInstance } from 'react-native';

import { sessionCard } from '@/components';
import { usePlanData } from '@/data/PlanDataProvider';
import { sessionPaces } from '@/data/sessionPaces.logic';
import { useToday } from '@/hooks/useToday';

import { adviceKeys, resultLink, sessionOn } from './session.logic';

/** Session detail: the plan's session on the day in the route. */
export function useSessionScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { date } = useLocalSearchParams<{ date: string }>();
  const { status, data, reload } = usePlanData();
  const today = useToday();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [adviceOpen, setAdviceOpen] = useState(false);
  const active = data?.active ?? null;
  const found = active && sessionOn(active.plan, date);
  const paces = data && found && sessionPaces(data, found.week, found.session.date);
  const link = found && resultLink(found.session, active.plan.goal, today);

  return {
    status: status === 'ready' ? null : status,
    onRetry: reload,
    card: found && paces && sessionCard(found.session, paces, t),
    advice: found ? adviceKeys(found.session).map((key) => ({ name: t(`session.advice.${key}.name`), text: t(`session.advice.${key}.text`) })) : [],
    adviceOpen,
    onToggleAdvice: () => setAdviceOpen((open) => !open),
    scrollRef,
    // The note is the last thing on the screen: without this its text opens below the fold.
    onContentSizeChange: () => {
      if (adviceOpen) scrollRef.current?.scrollToEnd({ animated: false });
    },
    onEnterResult: link ? () => router.navigate(link) : undefined, // not push: a double tap must not open it twice
    // Opened from a link there is nothing to go back to.
    onClose: () => (router.canGoBack() ? router.back() : router.replace('/plan')),
  };
}
