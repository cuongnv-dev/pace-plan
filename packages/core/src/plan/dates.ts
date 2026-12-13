import type { IsoDate, Session, SessionKind, Step, StepZone, Weekday } from './types';

const DAY_MS = 86_400_000;
const toMs = (d: IsoDate) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const fromMs = (ms: number): IsoDate => new Date(ms).toISOString().slice(0, 10);

/**
 * Throws on a malformed or impossible "YYYY-MM-DD" (2026-02-30): dates come from a picker, so this is a bug, not user input.
 */
export const assertIsoDate = (d: string): IsoDate => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || fromMs(toMs(d)) !== d) throw new RangeError(`Bad date: ${d}`);
  return d;
};

export const addDays = (d: IsoDate, n: number): IsoDate => fromMs(toMs(d) + n * DAY_MS);
/** b − a in days. */
export const daysBetween = (a: IsoDate, b: IsoDate): number => Math.round((toMs(b) - toMs(a)) / DAY_MS);
export const SUNDAY: Weekday = 6;
export const weekday = (d: IsoDate): Weekday => ((new Date(toMs(d)).getUTCDay() + 6) % 7) as Weekday;
export const mondayOf = (d: IsoDate): IsoDate => addDays(d, -weekday(d));
/** Weekday `offset` days from `day`, wrapping within the week (negative offsets too). */
export const shiftWeekday = (day: Weekday, offset: number): Weekday => ((((day + offset) % 7) + 7) % 7) as Weekday;

/** Session kinds that count as hard days for spacing (spec 7.3). */
export const HARD_KINDS: readonly SessionKind[] = ['quality', 'long', 'test', 'race'];

/** Km of a step: reps plus the jogs between them. Duration steps (strides) count 0. */
export const stepKm = ({ distanceM = 0, repeat = 1, recoveryM = 0 }: Step): number =>
  (distanceM * repeat + recoveryM * (repeat - 1)) / 1000;
export const sessionKm = (s: Session): number => s.steps.reduce((sum, step) => sum + stepKm(step), 0);
/** Km of `zone` reps in a session (jogs between reps are E). */
export const zoneKm = (s: Session, zone: StepZone): number =>
  s.steps.filter((st) => st.zone === zone).reduce((sum, st) => sum + ((st.distanceM ?? 0) * (st.repeat ?? 1)) / 1000, 0);
/** Km at T, I or R: the hard part of spec 7.3's 80% easy rule (M counts as easy). */
export const fastKm = (s: Session): number => zoneKm(s, 'T') + zoneKm(s, 'I') + zoneKm(s, 'R');
