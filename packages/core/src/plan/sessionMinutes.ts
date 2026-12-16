import type { ZonePaces } from '../paces';
import type { Session } from './types';

/**
 * How long a session takes at these paces, in minutes (not rounded): `min` at the fast E pace, `max` at the slow one.
 * An estimate for the screen only, no training rule uses it. 0 for the race: its time is the goal's.
 */
export const sessionMinutes = ({ steps }: Session, paces: ZonePaces): { min: number; max: number } => {
  const at = (easy: number) =>
    steps.reduce((sum, { zone, distanceM = 0, durationS, repeat = 1, recoveryM = 0, recoveryS = 0 }, i) => {
      if (zone === 'race') return sum;
      const pace = zone === 'E' ? easy : zone === 'W' ? 0 : paces[zone]; // a walk always has its time
      const recoveries = repeat > 1 ? repeat - 1 : i < steps.length - 1 ? 1 : 0;
      return sum + (durationS ?? (distanceM / 1000) * pace) * repeat + (recoveryS + (recoveryM / 1000) * easy) * recoveries;
    }, 0) / 60;
  return { min: at(paces.E.fast), max: at(paces.E.slow) };
};
