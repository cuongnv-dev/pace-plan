import { LONG_RUN, QUALITY_LIMITS } from '../rules';

/** Round `km` down to a multiple of `step` (tolerates float error). */
export const floorTo = (km: number, step: number) => Math.floor(km / step + 1e-9) * step;

/** Longest allowed long run of a week (spec 7.3), rounded down to 0.5 km (D2h). */
export const longRunKm = ({ weekKm, eSlowSecPerKm, longestRecentKm }: { weekKm: number; eSlowSecPerKm: number; longestRecentKm: number }): number => {
  const share =
    weekKm < LONG_RUN.splitWeekKm
      ? LONG_RUN.maxShareBelowSplit * weekKm
      : Math.min(LONG_RUN.maxShareFromSplit * weekKm, (LONG_RUN.maxMinutes * 60) / eSlowSecPerKm);
  return floorTo(Math.min(share, LONG_RUN.maxOfRecentLongest * longestRecentKm), LONG_RUN.roundKm);
};

/** Fast km allowed in one session of `zone` for a week of `weekKm` (spec 7.3); null below the floor. */
export const qualityFastKm = (zone: 'M' | 'T' | 'I' | 'R', weekKm: number, paceSecPerKm: number): number | null => {
  switch (zone) {
    case 'M': {
      const { share, maxKm, maxMinutes } = QUALITY_LIMITS.M;
      return Math.min(share * weekKm, maxKm, (maxMinutes * 60) / paceSecPerKm);
    }
    case 'T': {
      const km = QUALITY_LIMITS.T.share * weekKm;
      return km < QUALITY_LIMITS.floorKm.T ? null : km;
    }
    default: {
      const { share, maxKm } = QUALITY_LIMITS[zone];
      const km = Math.min(share * weekKm, maxKm);
      return km < QUALITY_LIMITS.floorKm[zone] ? null : km;
    }
  }
};
