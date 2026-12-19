import { formatOneDecimal, pacesForVdot, shownVdot, type RaceResult, type ResultWarning, type ZonePaces } from '@paceplan/core';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Keyboard } from 'react-native';

import { useSession } from '@/auth/SessionProvider';
import { resultKmRange, useResultForm } from '@/components';
import { PAGES } from '@/content/pages';
import { setPendingResult } from '@/data/pendingResult';
import { useListKey } from '@/hooks/useListKey';

type Outcome = { result: RaceResult; vdot: number; paces: ZonePaces; warning?: ResultWarning };

/** Pace screen logic: everything the screen shows that depends on data. */
export function usePaceScreen() {
  const { t } = useTranslation();
  const listKey = useListKey();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const { form, valid, submit } = useResultForm({ onEdit: () => setOutcome(null) });
  const router = useRouter();
  const { session } = useSession();

  // Login is asked for only here (spec 5 step 2); the result rides along to create-plan (D4c).
  const onCreatePlan = () => {
    setPendingResult(outcome?.result ?? null);
    router.navigate(session ? '/create-plan' : '/sign-in'); // not push: a double tap must not stack the form twice
  };

  const onCalculate = () => {
    Keyboard.dismiss(); // show the result, not the keyboard
    const read = submit();
    if (!read) return;
    const { distanceM, durationS } = read.result;
    const vdot = shownVdot(distanceM, durationS);
    const warning = read.warnings[0];
    setOutcome({ result: read.result, vdot, paces: pacesForVdot(vdot), warning });
    // The table appears below the fold: tell VoiceOver what happened.
    const announced = t('pace.resultAnnounce', { vdot: formatOneDecimal(vdot) });
    AccessibilityInfo.announceForAccessibility(warning ? `${announced} ${t(`warnings.${warning}`)}` : announced);
  };

  return {
    listKey,
    resultRange: t('pace.resultRange', resultKmRange()),
    form,
    canCalculate: valid,
    onCalculate,
    onCreatePlan,
    about: { label: PAGES.about.title, onPress: () => router.navigate('/page/about') },
    result: outcome && {
      vdot: formatOneDecimal(outcome.vdot),
      paces: outcome.paces,
      warning: outcome.warning && t(`warnings.${outcome.warning}`),
    },
  };
}
