import type { Cell, Piece, RaceWeek2Q, Rec, Rep } from './tables';

/**
 * One printed session: `long` = on the long-run day, `day4` = long-run day + 3 (session-days rule). Two sessions stand in the printed
 * order, so an L may fall on `day4` [CHOSEN].
 */
export type F18Session = { cell: Cell; slot: 'long' | 'day4'; raceSlot?: true };
export type F18Week = { p: number; sessions: F18Session[] };

// ---- Table 14.7, Final 18 by km (weeks 1…17 from the start), p364–368 ----
const Em = (min: number): Piece => ({ z: 'E', min });
const Mk = (km: number): Piece => ({ z: 'M', km });
const Tk = (km: number): Rep => ({ z: 'T', km });
const rs = (restMin: number): Rec => ({ restMin });
const X = (x: number, rep: Rep, rec?: Rec): Piece => (rec ? { x, rep, rec } : { x, rep });
const Ts = (n: number, km: number, restMin = 2) => X(n, Tk(km), rs(restMin)); // "n × (km T w/ restMin rest)"
const T1 = (km: number): Piece => ({ z: 'T', km });
const Lk = (km: number): Piece => ({ z: 'L', km, maxMin: 150 });
const q = (...pieces: Piece[]): Cell => ({ pieces });
const s = (cell: Cell, slot: 'long' | 'day4', raceSlot?: true): F18Session =>
  raceSlot ? { cell, slot, raceSlot } : { cell, slot };
const wk = (p: number, ...sessions: F18Session[]): F18Week => ({ p, sessions });

const MK = (a: number, km: number, b: number) => s(q(Em(a), Mk(km), Em(b)), 'long'); // M-day cell with its own E ends

export const FINAL18_KM: Readonly<Record<number, F18Week>> = {
  1: wk(0.8, s(q(Lk(30)), 'long'), s(q(Em(10), Mk(18)), 'day4')),
  2: wk(0.9, s(q(Em(10), Ts(2, 5, 3), Em(60)), 'day4')),
  3: wk(0.8, s(q(Em(10), Ts(4, 3), Em(30)), 'long', true), s(q(Lk(30)), 'day4')),
  4: wk(0.9, s(q(Em(30), X(5, Tk(1), { jogM: 400 }), Em(30)), 'long'), s(q(Em(10), Ts(4, 3), Em(40)), 'day4')),
  5: wk(1, s(q(Lk(30)), 'long'), s(q(Em(10), Mk(15), Em(30)), 'day4')),
  6: wk(0.8, s(q(Em(20), Ts(4, 3), Em(60)), 'day4')),
  7: wk(1, MK(30, 18, 30)),
  8: wk(0.9, s(q(Em(60), T1(4), Em(30), T1(3), Em(10)), 'long'), s(q(Lk(35)), 'day4')),
  9: wk(0.9, MK(30, 20, 20)),
  10: wk(0.8, s(q(Em(30), Ts(4, 3), Em(30)), 'long'), s(q(Em(10), T1(4), Em(10), T1(4), Em(40)), 'day4')),
  11: wk(0.9, s(q(Lk(35)), 'long')),
  12: wk(0.8, s(q(Em(10), Mk(20)), 'long'), s(q(Em(10), Ts(5, 2), Em(60)), 'day4')),
  13: wk(1, s(q(Em(10), Ts(4, 3), Em(10)), 'day4')),
  14: wk(0.9, s(q(Lk(35)), 'long'), s(q(Em(20), Mk(10), Em(10), T1(4), Em(10)), 'day4')),
  15: wk(0.8, s(q(Em(10), T1(5), Em(10), T1(4), Em(10), T1(3)), 'day4')),
  16: wk(0.7, s(q(Em(10), Mk(20), Em(50)), 'long'), s(q(Em(10), Ts(4, 2), Em(60)), 'day4')),
  17: wk(0.65, s(q(Em(30), Ts(3, 3), Em(20)), 'day4')),
};

/** Race week by km (day 5 Q2 = 20 E + 3 × 2 km T + 10 E); day 4 "400 min E" read as 50 min (D15). */
export const FINAL18_RACE_KM: RaceWeek2Q = {
  minutes: { 7: 90, 6: 60, 4: 50, 3: 30, 2: 30, 1: 30 },
  q2: q(Em(20), Ts(3, 2), Em(10)),
};

// ---- Table 14.8, Final 18 by time (minutes), p370–371; notation expanded here (plan 2e-c decisions) ----
const Mm = (min: number): Piece => ({ z: 'M', min });
const Lm = (min: number): Piece => ({ z: 'L', min });
const Tb = (...tMin: number[]): Piece => ({ tMin, restMin: 2 });
const blocks = (total: number, size: number) => Array.from({ length: total / size }, () => size);
const T40 = q(Em(10), Tb(...blocks(40, 10)));
/** TIR a-b-c: T as 5-min reps (1 min rest), 1 min rest, I as 2-min reps, 15 min as 5 × 3 (owner 2026-12-21), jogging as long as the rep (p369), R as 1-min reps (2 jog). */
const TIR = (a: number, b: number, c: number) => {
  const iMin = b === 15 ? 3 : 2;
  return q(Em(10), { tMin: blocks(a, 5), restMin: 1 }, { rest: 1 },
    { z: 'I', totalMin: b, repMin: iMin, jogMin: iMin }, { z: 'R', totalMin: c, repMin: 1, jogMin: 2 }, Em(10));
};
const TL = (b: number) => q(Em(10), Tb(...blocks(40, 10)), Em(b));
/** Starts at M, as printed: only a session that starts with T warms up (p369). */
const MT = (a: number, b: number) => q(Mm(a), { tMin: blocks(b, 5), restMin: 1 });

export const FINAL18_TIME: Readonly<Record<number, F18Week>> = {
  1: wk(1, s(q(Lm(150)), 'long'), s(TIR(15, 10, 5), 'day4')),
  2: wk(1, s(q(Em(60), Mm(40)), 'long'), s(TL(60), 'day4')),
  3: wk(1, s(TIR(20, 15, 6), 'day4')),
  4: wk(1, s(MT(60, 15), 'long'), s(q(Lm(150)), 'day4')),
  5: wk(1, s(TIR(20, 10, 10), 'day4')),
  6: wk(1, s(TL(70), 'long'), s(T40, 'day4', true)),
  7: wk(1, s(MT(80, 15), 'long')),
  8: wk(1, s(TIR(20, 10, 8), 'long'), s(q(Em(10), Tb(20, 20, 10, 10)), 'day4')),
  9: wk(1, s(T40, 'day4')),
  10: wk(1, s(TIR(20, 15, 10), 'long'), s(q(Lm(150)), 'day4')),
  11: wk(1, s(MT(80, 20), 'long')),
  12: wk(1, s(TIR(20, 10, 10), 'long'), s(q(Lm(150)), 'day4')),
  13: wk(1, s(TIR(20, 15, 10), 'day4')),
  14: wk(1, s(q(Em(10), Tb(20, 20, 15, 12, 6)), 'day4')),
  15: wk(1, s(q(Lm(150)), 'long'), s(q(Em(10), { z: 'I', totalMin: 20, repMin: 4, jogMin: 3 }), 'day4', true)),
  16: wk(0.7, s(q(Mm(80), Em(60)), 'long')),
  17: wk(0.65, s(TL(80), 'long'), s(T40, 'day4')),
};

/** Race week by time: 90 L, 60 E, T 20, 60 E, 40 E, 30, 30. */
export const FINAL18_RACE_TIME: RaceWeek2Q = {
  minutes: { 7: 90, 6: 60, 4: 60, 3: 40, 2: 30, 1: 30 },
  q2: q(Em(10), Tb(20)),
};
