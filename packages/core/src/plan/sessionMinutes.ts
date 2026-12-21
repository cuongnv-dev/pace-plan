import type { ZonePaces } from '../paces';
import type { Session, Step } from './types';

const isFast = (step?: Step): boolean => step !== undefined && step.zone !== 'E' && step.zone !== 'W';

/**
 * Whether the recovery of step `i` is also taken after its last rep: yes before another fast step, never before the
 * easy running that closes the session (owner 2026-12-20). A cell cut to fewer reps keeps the rest of the dropped ones.
 */
export const restsAfterLastRep = (steps: Step[], i: number): boolean => {
  const step = steps[i];
  if ((step?.repeat ?? 1) > 1) return isFast(step) && isFast(steps[i + 1]);
  return isFast(step) ? steps.slice(i + 1).some(isFast) : i < steps.length - 1;
};

/** How many times the recovery of step `i` is taken: between its reps, and after the last one when `restsAfterLastRep`. */
export const recoveryCount = (steps: Step[], i: number): number => (steps[i]?.repeat ?? 1) - 1 + (restsAfterLastRep(steps, i) ? 1 : 0);

/**
 * How long a session takes at these paces, in minutes (not rounded): `min` at the fast E pace, `max` at the slow one.
 * An estimate for the screen only, no training rule uses it. 0 for the race: its time is the goal's.
 */
export const sessionMinutes = ({ steps }: Session, paces: ZonePaces): { min: number; max: number } => {
  const at = (easy: number) =>
    steps.reduce((sum, { zone, distanceM = 0, durationS, repeat = 1, recoveryM = 0, recoveryS = 0 }, i) => {
      if (zone === 'race') return sum;
      const pace = zone === 'E' ? easy : zone === 'W' ? 0 : paces[zone]; // a walk always has its time
      return sum + (durationS ?? (distanceM / 1000) * pace) * repeat + (recoveryS || (recoveryM / 1000) * easy) * recoveryCount(steps, i);
    }, 0) / 60;
  return { min: at(paces.E.fast), max: at(paces.E.slow) };
};
