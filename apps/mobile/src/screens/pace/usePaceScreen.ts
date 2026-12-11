import { formatKm, RESULT_LIMITS } from '@paceplan/core';
import { useTranslation } from 'react-i18next';

/** Pace screen logic: everything the screen shows that depends on data. */
export function usePaceScreen() {
  const { t } = useTranslation();
  return {
    resultRange: t('pace.resultRange', {
      minKm: formatKm(RESULT_LIMITS.minDistanceM),
      maxKm: formatKm(RESULT_LIMITS.maxDistanceM),
    }),
  };
}
