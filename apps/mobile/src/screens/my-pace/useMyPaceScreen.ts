import { formatKm, formatOneDecimal, pacesForVdot, RACE_DISTANCE_M } from '@paceplan/core';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { formatDuration } from '@/components';
import type { VdotEntry } from '@/data/planApi';
import { usePlanData } from '@/data/PlanDataProvider';
import { useListKey } from '@/hooks/useListKey';
import { formatFullDate } from '@/i18n/formatDate';
import { spokenText } from '@/i18n/spoken.logic';

/** Pace tab of a signed-in runner: the saved VDOT, its paces and its history; `current` is null without one. */
export function useMyPaceScreen() {
  const { t } = useTranslation();
  const listKey = useListKey();
  const router = useRouter();
  const { status, data, reload } = usePlanData();
  const distanceName = (m: number) => {
    if (m === RACE_DISTANCE_M.HM) return t('plan.hm');
    return m === RACE_DISTANCE_M.FM ? t('pace.marathon') : t('session.km', { km: formatKm(m) });
  };
  const history = (data?.vdotHistory ?? []).map(({ id, vdot, appliedOn, result }, i) => {
    const row = {
      id,
      date: formatFullDate(appliedOn),
      vdot: formatOneDecimal(vdot),
      result: result ? t('pace.historyResult', { distance: distanceName(result.distanceM), time: formatDuration(result.durationS) }) : undefined,
    };
    return { ...row, canEdit: i === 0 && result !== null, accessibilityLabel: spokenText([row.date, `${t('pace.vdot')} ${row.vdot}`, row.result].filter(Boolean).join('. '), t) };
  });
  const newest = data?.vdotHistory[0];
  const currentView = (entry: VdotEntry) => {
    const vdot = formatOneDecimal(entry.vdot);
    const appliedFrom = t('pace.appliedFrom', { date: formatFullDate(entry.appliedOn) });
    return { vdot, appliedFrom, accessibilityLabel: `${t('pace.vdot')} ${vdot}. ${appliedFrom}`, paces: pacesForVdot(entry.vdot) };
  };

  return {
    listKey,
    status: status === 'ready' ? null : status,
    onRetry: reload,
    current: newest ? currentView(newest) : null,
    history,
    onNewResult: () => router.navigate('/new-result'), // not push: a double tap must not stack the form twice
    onEdit: () => router.navigate('/new-result?edit=1'),
  };
}
