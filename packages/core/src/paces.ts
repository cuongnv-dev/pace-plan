import { RACE_DISTANCE_M } from './distances';
import { E_FRACTION_CURVES, I_SLOWER_S_PER_KM, M_SLOWER_S_PER_KM, R_GAP_S_PER_400M, ZONE_FRACTIONS } from './rules';
import { raceTimeForVdot, velocityAtVo2 } from './vdot';

/** Training paces in s/km, unrounded. E is a range: fast end and slow end. */
export type ZonePaces = { E: { fast: number; slow: number }; M: number; T: number; I: number; R: number };

type Curve = readonly (readonly [number, number])[];

/** Value of a curve at x: straight lines between points; the end segments continue outside them. */
const onCurve = (curve: Curve, x: number): number => {
  const above = curve.findIndex(([px]) => px >= x);
  const i = above === -1 ? curve.length - 1 : Math.max(above, 1);
  const lo = curve[i - 1];
  const hi = curve[i];
  if (!lo || !hi) throw new Error('a pace curve needs at least 2 points');
  return lo[1] + ((hi[1] - lo[1]) * (x - lo[0])) / (hi[0] - lo[0]);
};

/** Pace (s/km) whose VO2 cost is fraction × VDOT. */
const paceAtFraction = (fraction: number, vdot: number): number => 60000 / velocityAtVo2(fraction * vdot);

/** Zone paces for a VDOT, fitted to book Table 5.2, I and R below VDOT 30 to Table 5.3 (spec 7.1; rules.ts). Valid for VDOT 27–85: 27 is the lowest a training block uses (FM_CYCLE4, 30 − 3). */
export const pacesForVdot = (vdot: number): ZonePaces => {
  const I = paceAtFraction(ZONE_FRACTIONS.I, vdot) + onCurve(I_SLOWER_S_PER_KM, vdot);
  return {
    E: {
      fast: paceAtFraction(onCurve(E_FRACTION_CURVES.fast, vdot), vdot),
      slow: paceAtFraction(onCurve(E_FRACTION_CURVES.slow, vdot), vdot),
    },
    M: (raceTimeForVdot(RACE_DISTANCE_M.FM, vdot) * 1000) / RACE_DISTANCE_M.FM + onCurve(M_SLOWER_S_PER_KM, vdot),
    T: paceAtFraction(ZONE_FRACTIONS.T, vdot),
    I,
    R: I - onCurve(R_GAP_S_PER_400M, vdot) * 2.5,
  };
};
