import { formatMinSec, formatOneDecimal, formatPace, speedKmh, type ZonePaces } from '@paceplan/core';

import type { Zone } from '../ZoneBadge/ZoneBadge';

export const ZONES: readonly Zone[] = ['E', 'M', 'T', 'I', 'R'];

/** Shown pace and speed: E is a range (fast–slow), the other zones one value. */
export function zoneFigures(paces: ZonePaces, zone: Zone) {
  if (zone === 'E') {
    const { fast, slow } = paces.E;
    return {
      pace: `${formatMinSec(fast)}–${formatPace(slow)}`,
      speed: `${formatOneDecimal(speedKmh(slow))}–${formatOneDecimal(speedKmh(fast))}`,
    };
  }
  const p = paces[zone];
  return { pace: formatPace(p), speed: formatOneDecimal(speedKmh(p)) };
}
