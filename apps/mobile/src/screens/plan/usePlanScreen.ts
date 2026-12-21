import type { IsoDate } from '@paceplan/core';
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { LayoutChangeEvent, ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUnistyles } from 'react-native-unistyles';

import { usePlanData } from '@/data/PlanDataProvider';
import { planSummary } from '@/data/planSummary.logic';
import { planWeeks } from '@/data/planWeeks.logic';
import { useListKey } from '@/hooks/useListKey';
import { useToday } from '@/hooks/useToday';
import { spokenText } from '@/i18n/spoken.logic';

/** Plan: the active plan by week, opened at the current week. */
export function usePlanScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets(); // inside a tab, bottom counts the tab bar
  const { status, data, reload } = usePlanData();
  const today = useToday();
  const listKey = useListKey();
  const scrollRef = useRef<ScrollViewInstance>(null);
  // The list and the week already scrolled to: a new plan or a reload mounts a new list, and a new week can begin while it is open.
  const scrolled = useRef<{ list: ScrollViewInstance; week: number }>(null);
  const active = data?.active ?? null;
  const summary = active && planSummary(active, t);
  const weeks = data && active ? planWeeks(active.plan, today, t, { runs: data.runs, sessionIds: active.sessionIds, pastRaces: data.pastRaces }) : [];

  return {
    status: status === 'ready' ? null : status,
    onRetry: reload,
    listKey: `${active?.id}-${listKey}`, // a new plan gets a new list too, back at the top
    summary: summary && { ...summary, spokenRace: spokenText(summary.race, t) },
    weeks,
    scrollRef,
    insets,
    onCurrentWeekLayout: ({ nativeEvent }: LayoutChangeEvent) => {
      const list = scrollRef.current;
      const week = weeks.findIndex((w) => w.isCurrent);
      if (!list || (scrolled.current?.list === list && scrolled.current.week === week)) return;
      scrolled.current = { list, week };
      if (week === 0) return; // already in view, and the summary above it stays visible
      list.scrollTo({ y: nativeEvent.layout.y - insets.top - theme.space.md, animated: false });
    },
    onOpenDay: (date: IsoDate) => router.navigate(`/session/${date}`), // not push: a double tap must not open it twice
    onCreatePlan: () => router.navigate('/create-plan'),
  };
}
