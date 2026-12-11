import type { IsoDate, Session, Step, Weekday } from './types';

const DAY_MS = 86_400_000;
const toMs = (d: IsoDate) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const fromMs = (ms: number): IsoDate => new Date(ms).toISOString().slice(0, 10);

export const addDays = (d: IsoDate, n: number): IsoDate => fromMs(toMs(d) + n * DAY_MS);
/** b − a in days. */
export const daysBetween = (a: IsoDate, b: IsoDate): number => Math.round((toMs(b) - toMs(a)) / DAY_MS);
export const weekday = (d: IsoDate): Weekday => ((new Date(toMs(d)).getUTCDay() + 6) % 7) as Weekday;
export const mondayOf = (d: IsoDate): IsoDate => addDays(d, -weekday(d));

/** Km of a step: reps plus the jogs between them. Duration steps (strides) count 0. */
export const stepKm = ({ distanceM = 0, repeat = 1, recoveryM = 0 }: Step): number =>
  (distanceM * repeat + recoveryM * (repeat - 1)) / 1000;
export const sessionKm = (s: Session): number => s.steps.reduce((sum, step) => sum + stepKm(step), 0);
