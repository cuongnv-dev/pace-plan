import { RACE_DISTANCE_M } from './distances';
import { R_FASTER_THAN_I_S_PER_KM, ZONE_FRACTIONS } from './rules';
import { raceTimeForVdot, velocityAtVo2 } from './vdot';

/** Training paces in s/km, unrounded. E is a range: fast end and slow end. */
export type ZonePaces = { E: { fast: number; slow: number }; M: number; T: number; I: number; R: number };


/** Pace (s/km) whose VO2 cost is fraction × VDOT. */
const paceAtFraction = (fraction: number, vdot: number): number => 60000 / velocityAtVo2(fraction * vdot);

/** Zone paces for a VDOT (decision D1; rules.ts). Callers keep VDOT inside VDOT_LIMITS. */
export const pacesForVdot = (vdot: number): ZonePaces => {
  const I = paceAtFraction(ZONE_FRACTIONS.I, vdot);
  return {
    E: { fast: paceAtFraction(ZONE_FRACTIONS.E.fast, vdot), slow: paceAtFraction(ZONE_FRACTIONS.E.slow, vdot) },
    M: (raceTimeForVdot(RACE_DISTANCE_M.FM, vdot) * 1000) / RACE_DISTANCE_M.FM,
    T: paceAtFraction(ZONE_FRACTIONS.T, vdot),
    I,
    R: I - R_FASTER_THAN_I_S_PER_KM,
  };
};
