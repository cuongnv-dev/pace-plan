import { formatOneDecimal, pacesForVdot, shownVdot, validateResult, type RaceResult, type ResultWarning, type ZonePaces } from '@paceplan/core';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Keyboard } from 'react-native';

import { useSession } from '@/auth/SessionProvider';
import { resultKmRange, resultValues, useResultForm } from '@/components';
import { PAGES } from '@/content/pages';
import { getPendingResult, setPendingResult } from '@/data/pendingResult';
import { useListKey } from '@/hooks/useListKey';
import { toIsoDate } from '@/i18n/isoDate';

type Outcome = { vdot: number; paces: ZonePaces; warning?: ResultWarning };
const outcomeOf = (result: RaceResult): Outcome => {
  const vdot = shownVdot(result.distanceM, result.durationS);
  const check = validateResult(result, toIsoDate(new Date()));
  return { vdot, paces: pacesForVdot(vdot), warning: check.ok ? check.warnings[0] : undefined };
};

/** Pace screen logic: everything the screen shows that depends on data. */
export function usePaceScreen() {
  const { t } = useTranslation();
  const listKey = useListKey();
  const router = useRouter();
  const { session } = useSession();
  // A result calculated before sign-in is still the one a plan starts from, so it is shown again. Signed out, one that is
  // still there belongs to the account that just left.
  const [carried] = useState(() => (session ? getPendingResult() : null));
  const [outcome, setOutcome] = useState(() => carried && outcomeOf(carried));
  const { form, valid, submit } = useResultForm({
    initial: carried ? resultValues(carried) : undefined,
    onEdit: () => {
      setOutcome(null);
      setPendingResult(null);
    },
  });

  // Login is asked for only here (spec 5 step 2).
  const onCreatePlan = () => router.navigate(session ? '/create-plan' : '/sign-in?next=create-plan'); // not push: a double tap must not stack the form twice

  const onCalculate = () => {
    Keyboard.dismiss(); // show the result, not the keyboard
    const read = submit();
    if (!read) return;
    const next = outcomeOf(read.result);
    setOutcome(next);
    setPendingResult(read.result); // the result on screen is the one a plan starts from, wherever it is begun (D4c)
    // The table appears below the fold: tell VoiceOver what happened.
    const announced = t('pace.resultAnnounce', { vdot: formatOneDecimal(next.vdot) });
    AccessibilityInfo.announceForAccessibility(next.warning ? `${announced} ${t(`warnings.${next.warning}`)}` : announced);
  };

  return {
    listKey,
    resultRange: t('pace.resultRange', resultKmRange()),
    form,
    canCalculate: valid,
    onCalculate,
    onCreatePlan,
    signIn: session ? null : { label: t('pace.signIn'), onPress: () => router.navigate('/sign-in') }, // a returning runner needs no result first
    about: { label: PAGES.about.title, onPress: () => router.navigate('/page/about') },
    result: outcome && {
      vdot: formatOneDecimal(outcome.vdot),
      paces: outcome.paces,
      warning: outcome.warning && t(`warnings.${outcome.warning}`),
    },
  };
}
