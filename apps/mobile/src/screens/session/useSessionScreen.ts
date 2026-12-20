import { chooseRun } from '@paceplan/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ScrollViewInstance } from 'react-native';

import { sessionCard } from '@/components';
import { usePlanData } from '@/data/PlanDataProvider';
import { sessionOn } from '@/data/planWeeks.logic';
import { runText } from '@/data/runText.logic';
import { sessionPaces } from '@/data/sessionPaces.logic';
import { useLinkRuns } from '@/hooks/useLinkRuns';
import { useToday } from '@/hooks/useToday';

import { adviceKeys, resultLink, runsOn } from './session.logic';

/** Session detail: the plan's session on the day in the route. */
export function useSessionScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { date } = useLocalSearchParams<{ date: string }>();
  const { status, data, reload } = usePlanData();
  const today = useToday();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [adviceOpen, setAdviceOpen] = useState(false);
  const scrollToAdvice = useRef(false);
  const { link: linkRuns, busy, error } = useLinkRuns();
  const active = data?.active ?? null;
  const found = active && sessionOn(active.plan, date);
  const paces = data && found && sessionPaces(data, found.week, found.session.date);
  const link = found && resultLink(found.session, active.plan.goal, today);

  const runList = () => {
    const sessionId = active?.sessionIds[date];
    if (!data || !active || sessionId === undefined) return null;
    const runs = runsOn(date, data.runs, active.sessionIds).map((run) => {
      const { title, detail, label } = runText(run, t);
      const matched = run.sessionId === sessionId;
      return {
        id: run.uuid,
        title,
        detail: matched ? `${detail}\n${t('runs.matched')}` : detail,
        label: matched ? `${label}, ${t('runs.matched')}` : label,
        matched,
        onPress: () => linkRuns(chooseRun(data.runs, run, sessionId)),
      };
    });
    return runs.length ? { runs, busy, error } : null;
  };

  return {
    status: status === 'ready' ? null : status,
    onRetry: reload,
    card: found && paces && sessionCard(found.session, paces, t),
    runList: runList(),
    advice: found ? adviceKeys(found.session).map((key) => ({ name: t(`session.advice.${key}.name`), text: t(`session.advice.${key}.text`) })) : [],
    adviceOpen,
    onToggleAdvice: () => {
      scrollToAdvice.current = !adviceOpen;
      setAdviceOpen(!adviceOpen);
    },
    scrollRef,
    // The note is the last thing on the screen: without this its text opens below the fold.
    // Once per opening: the list of runs above it can change too.
    onContentSizeChange: () => {
      if (scrollToAdvice.current) scrollRef.current?.scrollToEnd({ animated: false });
      scrollToAdvice.current = false;
    },
    onEnterResult: link ? () => router.navigate(link) : undefined, // not push: a double tap must not open it twice
    // Opened from a link there is nothing to go back to.
    onClose: () => (router.canGoBack() ? router.back() : router.replace('/plan')),
  };
}
