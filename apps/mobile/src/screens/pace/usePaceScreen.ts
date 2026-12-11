import { formatKm, formatOneDecimal, pacesForVdot, RESULT_LIMITS, vdotFromResult, type ZonePaces } from '@paceplan/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Keyboard } from 'react-native';

import { useResultForm } from '@/components';

type Outcome = { vdot: number; paces: ZonePaces; warning?: 'resultAging' | 'resultStale' };

/** Pace screen logic: everything the screen shows that depends on data. */
export function usePaceScreen() {
  const { t } = useTranslation();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const { form, submit } = useResultForm({ onEdit: () => setOutcome(null) });

  const onCalculate = () => {
    Keyboard.dismiss(); // show the result, not the keyboard
    const read = submit();
    if (!read) {
      setOutcome(null); // never leave the previous table next to an error
      return;
    }
    const { distanceM, durationS } = read.result;
    const vdot = vdotFromResult(distanceM, durationS);
    const warning = read.warnings[0];
    setOutcome({ vdot, paces: pacesForVdot(vdot), warning });
    // The table appears below the fold: tell VoiceOver what happened.
    const announced = t('pace.resultAnnounce', { vdot: formatOneDecimal(vdot) });
    AccessibilityInfo.announceForAccessibility(warning ? `${announced} ${t(`warnings.${warning}`)}` : announced);
  };

  return {
    resultRange: t('pace.resultRange', {
      minKm: formatKm(RESULT_LIMITS.minDistanceM),
      maxKm: formatKm(RESULT_LIMITS.maxDistanceM),
    }),
    form,
    onCalculate,
    result: outcome && {
      vdot: formatOneDecimal(outcome.vdot),
      paces: outcome.paces,
      warning: outcome.warning && t(`warnings.${outcome.warning}`),
    },
  };
}
