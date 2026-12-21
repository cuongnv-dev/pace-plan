import type { ZonePaces } from '@paceplan/core';
import { useTranslation } from 'react-i18next';

import { spokenText } from '@/i18n/spoken.logic';

import { ZONES, zoneFigures } from './zoneTable.logic';

/** One formatted row per zone, with the sentence VoiceOver reads. */
export function useZoneTable(paces: ZonePaces) {
  const { t } = useTranslation();
  return ZONES.map((zone) => {
    const { pace, speed } = zoneFigures(paces, zone);
    const name = t(`zones.${zone}.name`);
    const purpose = t(`zones.${zone}.purpose`);
    return {
      zone,
      name,
      pace,
      detail: t('zones.detail', { speed, purpose }),
      accessibilityLabel: spokenText(t('zones.spoken', { zone, name, pace, speed, purpose }), t),
    };
  });
}
