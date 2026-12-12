import { formatOneDecimal, formatPace, speedKmh, type ZonePaces } from '@paceplan/core';

import type { Zone } from '../ZoneBadge/ZoneBadge';

export const ZONES: readonly Zone[] = ['E', 'M', 'T', 'I', 'R'];

/** Pace rounded to whole seconds, split for speech ("5 phút 12 giây"). */
export const paceParts = (secPerKm: number): { min: number; sec: number } => {
  const s = Math.round(secPerKm);
  return { min: Math.floor(s / 60), sec: s % 60 };
};

/** Shown pace and speed: E is a range (fast–slow), the other zones one value. */
export function zoneFigures(paces: ZonePaces, zone: Zone) {
  if (zone === 'E') {
    const { fast, slow } = paces.E;
    const speeds = [formatOneDecimal(speedKmh(slow)), formatOneDecimal(speedKmh(fast))] as const;
    return {
      pace: `${formatPace(fast).replace('/km', '')}–${formatPace(slow)}`,
      speed: speeds.join('–'),
      speeds,
      spokenParts: [paceParts(fast), paceParts(slow)] as const,
    };
  }
  const p = paces[zone];
  const speed = formatOneDecimal(speedKmh(p));
  return { pace: formatPace(p), speed, speeds: [speed] as const, spokenParts: [paceParts(p)] as const };
}
