import { recoveryCount } from './sessionMinutes';
import type { IsoDate, Session, SessionKind, Step, StepZone, Weekday } from './types';

const DAY_MS = 86_400_000;
const toMs = (d: IsoDate) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const fromMs = (ms: number): IsoDate => new Date(ms).toISOString().slice(0, 10);

/**
 * Throws on a malformed or impossible "YYYY-MM-DD" (2026-02-30): dates come from a picker, so this is a bug, not user input. The message holds no date: error text can reach Expo (`Expo-Fatal-Error`).
 */
export const assertIsoDate = (d: string): IsoDate => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || fromMs(toMs(d)) !== d) throw new RangeError('Bad date, expected YYYY-MM-DD');
  return d;
};

export const addDays = (d: IsoDate, n: number): IsoDate => fromMs(toMs(d) + n * DAY_MS);
/** b − a in days. */
export const daysBetween = (a: IsoDate, b: IsoDate): number => Math.round((toMs(b) - toMs(a)) / DAY_MS);
export const SUNDAY: Weekday = 6;
export const weekday = (d: IsoDate): Weekday => ((new Date(toMs(d)).getUTCDay() + 6) % 7) as Weekday;

/** The last `day` of the week on or before `date`. */
export const lastWeekday = (date: IsoDate, day: Weekday): IsoDate => addDays(date, -((weekday(date) - day + 7) % 7));

/** Session kinds that count as hard days for spacing (spec 7.3). */
export const HARD_KINDS: readonly SessionKind[] = ['quality', 'long', 'test', 'race'];

/** Km of a step: reps plus `recoveries` jogs or walks (by default the ones between the reps). Duration steps (strides) count 0. */
export const stepKm = ({ distanceM = 0, repeat = 1, recoveryM = 0 }: Step, recoveries = repeat - 1): number =>
  (distanceM * repeat + recoveryM * recoveries) / 1000;
/** Km a runner covers who follows the session, each recovery taken included. */
export const sessionKm = ({ steps }: Session): number => steps.reduce((sum, step, i) => sum + stepKm(step, recoveryCount(steps, i)), 0);
/**
 * Km without timed recoveries and the recovery after the last rep, for the rules that must not move with them (owner 2026-12-21):
 * the printed sessions of a week against its km (HM fit, `sessionsOverWeek`) and the longest recent run of the 110% rule.
 */
export const printedKm = ({ steps }: Session): number => steps.reduce((sum, step) => sum + stepKm(step.recoveryS ? { ...step, recoveryM: 0 } : step), 0);
/** Km of `zone` reps in a session (jogs between reps are E). */
export const zoneKm = (s: Session, zone: StepZone): number =>
  s.steps.filter((st) => st.zone === zone).reduce((sum, st) => sum + ((st.distanceM ?? 0) * (st.repeat ?? 1)) / 1000, 0);
