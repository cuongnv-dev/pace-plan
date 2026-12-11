import type { ZonePaces } from '@paceplan/core';
import { useTranslation } from 'react-i18next';

import { ZONES, zoneFigures } from './zoneTable.logic';

/** One formatted row per zone, with the sentence VoiceOver reads. */
export function useZoneTable(paces: ZonePaces) {
  const { t } = useTranslation();
  return ZONES.map((zone) => {
    const { pace, speed, speeds, spokenParts } = zoneFigures(paces, zone);
    const name = t(`zones.${zone}.name`);
    const purpose = t(`zones.${zone}.purpose`);
    const spoken = spokenParts.map((p) => t('zones.spokenPace', p));
    // Ranges are spoken with "đến": VoiceOver may read the dash as "trừ" (minus) or skip it.
    const spokenRange = (parts: readonly string[]) =>
      parts.length === 2 ? t('zones.spokenRange', { from: parts[0], to: parts[1] }) : parts[0];
    return {
      zone,
      name,
      pace,
      detail: t('zones.detail', { speed, purpose }),
      accessibilityLabel: t('zones.spoken', {
        zone,
        name,
        pace: spokenRange(spoken),
        speed: spokenRange(speeds),
        purpose,
      }),
    };
  });
}
