import type { Cell, RaceWeek2Q } from './tables';

/** Minutes-based piece; `W` is walking. `x`: reps of a run with a walk after each; `st`: strides. */
export type BasicPiece =
  | { z: 'E' | 'T' | 'M' | 'W'; min: number }
  | { x: number; run: { z: 'E' | 'T'; min: number }; walkMin: number }
  | { st: number };
export type BasicCell = { pieces: BasicPiece[]; long?: true; raceSlot?: true };
export type BasicWeek = { A: BasicCell; B: BasicCell; C: BasicCell; D: BasicCell; E: BasicCell } | { q1: BasicCell; q2: BasicCell };

// Table 14.2, p317-319. Ranges take the upper value; A "repeat" cell copies the row it names; with no name, the row above: B copies A, D copies C (p317).
const m = (z: 'E' | 'T' | 'M' | 'W', min: number): BasicPiece => ({ z, min });
const E = (min: number) => m('E', min);
const W = (min: number) => m('W', min);
const rw = (x: number, min: number, walkMin: number, z: 'E' | 'T' = 'E'): BasicPiece => ({ x, run: { z, min }, walkMin });
const c = (...pieces: BasicPiece[]): BasicCell => ({ pieces });
const L = (min: number): BasicCell => ({ pieces: [E(min)], long: true });
const abcde = (A: BasicCell, C: BasicCell, E_: BasicCell, B = A, D = C): BasicWeek => ({ A, B, C, D, E: E_ });
const w1816 = () => abcde(c(rw(15, 1, 1)), c(rw(9, 1, 1), rw(3, 2, 2)), c(rw(9, 1, 1), rw(2, 3, 3)));
const a1312 = (): BasicCell => c(E(5), W(3), rw(5, 3, 2, 'T'), { st: 10 });
const bd = c(rw(3, 10, 5));
const a11 = (): BasicCell => c(E(10), W(5), { st: 5 }, W(5), rw(2, 10, 5));
const e11 = (last: number): BasicCell => c(E(10), W(5), { st: 5 }, W(5), m('T', 20), W(5), E(last));
const q = (...pieces: BasicPiece[]): BasicCell => ({ pieces });
const tw = (x: number, min: number, walkMin: number) => rw(x, min, walkMin, 'T');

export const BASIC_TABLE: Readonly<Record<number, BasicWeek>> = {
  18: w1816(), 17: w1816(), 16: w1816(),
  15: abcde(c(rw(4, 5, 5)), c(rw(10, 2, 2)), c(rw(5, 4, 4))),
  14: abcde(c(rw(4, 5, 5)), c(rw(10, 2, 2)), c(rw(3, 4, 4), E(20), W(6))),
  13: abcde(a1312(), a1312(), c(E(5), W(5), tw(3, 5, 2), E(15), W(4)), bd, bd),
  12: abcde(a1312(), a1312(), c(E(5), W(5), tw(2, 5, 2), E(30), W(6)), bd, bd),
  11: abcde(a11(), { pieces: [E(5), W(5), E(20), W(5), m('T', 5), W(5), E(5), W(5)] }, e11(10), a11(), c(rw(3, 10, 5))),
  10: abcde(a11(), { pieces: [E(5), W(5), E(20), W(5), m('T', 5), W(5), E(5), W(5)], raceSlot: true }, e11(20), a11(), c(rw(3, 10, 5))),
  9: { q1: L(90), q2: q(E(10), m('T', 15), E(5), tw(2, 10, 2), m('T', 5), E(10)) },
  8: { q1: q(E(10), tw(4, 6, 2), E(60), tw(2, 8, 2)), q2: q(E(10), tw(4, 6, 2), W(10), tw(3, 6, 2)) },
  7: { q1: q(m('M', 105)), q2: q(E(10), tw(3, 10, 2), E(40)) },
  6: { q1: L(120), q2: q(E(10), tw(6, 6, 1), E(10)) },
  5: { q1: q(E(10), tw(4, 6, 1), E(60), tw(3, 6, 1)), q2: q(E(10), tw(4, 10, 2), E(10)) },
  4: { q1: L(150), q2: q(E(10), tw(4, 10, 2), E(10)) },
  3: { q1: q(m('M', 135)), q2: q(E(10), tw(3, 12, 2), E(10)) },
  2: { q1: L(135), q2: q(E(10), tw(7, 6, 1), E(10)) },
};

/** Race week: day 7 90 E, 6 60 E, 5 = q2, 4 45 E (30–45), 3 30 E, 2 30 E (may rest), 1 30 E. p319 */
export const BASIC_RACE: RaceWeek2Q = {
  minutes: { 7: 90, 6: 60, 4: 45, 3: 30, 2: 30, 1: 30 },
  q2: { pieces: [{ z: 'E', min: 10 }, { tMin: [5, 5, 5, 5], restMin: 2 }, { z: 'E', min: 10 }] } satisfies Cell,
};
