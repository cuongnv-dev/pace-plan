import { pacesForVdot, type ZonePaces } from '../../paces';
import { BASIC, FM_2Q } from '../../rules';
import { addDays, daysBetween, sessionKm } from '../dates';
import { bookEasyRun, easyDays } from '../fill';
import { kmForMinutes, longestRecentKm, metresIn, minEasyRunKm, recentLongCapKm, timedRecovery, walkMetres } from '../limits';
import { fmRuns } from '../volume';
import type { IsoDate, Plan, PlanInput, Session, Step, Week } from '../types';
import { BASIC_RACE, BASIC_TABLE, type BasicCell, type BasicPiece, type BasicWeek } from './basicTable';
import { fmCalendar, q1DateOf, weeksToRace } from './calendar';
import { fmPlanOf, fmRaceSession } from './plan';
import { mOverCap } from './warnings';
import { fmSession } from './sessions';

const step = (z: 'E' | 'T' | 'M' | 'W', min: number, paces: ZonePaces): Step => ({
  zone: z, durationS: min * 60, distanceM: z === 'W' ? walkMetres(min * 60) : metresIn(min * 60, z === 'E' ? paces.E.slow : paces[z]),
});
const toStep = (p: BasicPiece, paces: ZonePaces): Step =>
  'st' in p ? { zone: 'R', durationS: BASIC.strideS, repeat: p.st, recoveryS: BASIC.strideWalkS, recovery: 'rest' }
    : 'x' in p ? { ...step(p.run.z, p.run.min, paces), repeat: p.x, ...timedRecovery('walk', p.walkMin * 60, paces.E.slow) }
      : step(p.z, p.min, paces);

const session = (date: IsoDate, cell: BasicCell, paces: ZonePaces): Session => {
  // The walk after the last rep is a step of its own when more running follows: `recoveryS` is shown between reps only.
  const steps = cell.pieces.flatMap((p, i) => {
    const next = cell.pieces[i + 1];
    const walk = 'x' in p && next && !('z' in next && next.z === 'W');
    return walk ? [toStep(p, paces), step('W', p.walkMin, paces)] : [toStep(p, paces)];
  });
  const kind = cell.long ? 'long' : steps.some((s) => s.zone === 'T' || s.zone === 'M') ? 'quality' : 'easy';
  return { date, kind, steps, ...(cell.raceSlot ? { raceSlot: true as const } : {}) };
};
const easy = (date: IsoDate, min: number, paces: ZonePaces): Session => ({ date, kind: 'easy', steps: [step('E', min, paces)] });

const hasWalk = (cell: BasicCell) => cell.pieces.some((p) => 'x' in p || ('z' in p && p.z === 'W'));
/** A cell with T or M is a Q session (as `session` sets its kind). */
const hasTOrM = (cell: BasicCell) => cell.pieces.some((p) => { const z = 'x' in p ? p.run.z : 'z' in p ? p.z : undefined; return z === 'T' || z === 'M'; });

/** Book week `w`; plans over 18 weeks repeat weeks 16–18 (D8). */
const bookWeek = (w: number): BasicWeek => {
  const book = BASIC_TABLE[w > BASIC.nativeWeeks ? (BASIC.repeatWeeks[(w - BASIC.nativeWeeks - 1) % BASIC.repeatWeeks.length] as number) : w];
  if (!book) throw new RangeError(`No Basic week ${w}`);
  return book;
};

/**
 * Daniels' Basic plan (Table 14.2; Plan 2e-d): sessions A–E by minutes with run/walk in weeks 18–10, two Q (long-run
 * day and 3 days later) plus 30 min E runs in weeks 9–2, the race week by minutes. No volume staircase or caps (D19):
 * week km is the sum of the sessions. More than 18 weeks repeat weeks 18–16 (D8). VDOT now throughout.
 */
export const generateBasic = (input: PlanInput): Plan => {
  const runs = fmRuns(input.runsPerWeek);
  const paces = pacesForVdot(input.vdot);
  const calendar = fmCalendar(input.today, input.raceDate);
  const n = calendar.weeks.length;
  const minE = minEasyRunKm(paces.E.slow);
  const done: Session[] = []; // runs of earlier weeks: the 110% rule counts any run (spec "longest run")
  // Week 0 (days before the first book week): no sessions, Basic starts at its own first week.
  const weeks: Week[] = calendar.week0 ? [{ index: 0, phase: 'pre', ...calendar.week0, km: 0, recovery: false, taper: false, sessions: [] }] : [];

  // A long run over 110% of the longest recent run is cut to it and loses its book minutes (owner 2026-12-15).
  const capLong = (s: Session, thisWeek: Session[]): Session => {
    const cap = recentLongCapKm(longestRecentKm([...done, ...thisWeek], s.date, input));
    return s.kind === 'long' && sessionKm(s) > cap ? { ...s, steps: [{ zone: 'E', distanceM: cap * 1000 }] } : s;
  };

  for (const cw of calendar.weeks) {
    const w = weeksToRace(n, cw.index);
    const winStart = addDays(input.raceDate, -7 * w);
    const end = addDays(cw.start, cw.days - 1);
    const sessions: Session[] = [];

    if (w === 1) {
      // Race week: the book's days kept by runs/week (≤ 4 runs: days apart), day 5 the T session, E at the book's minutes.
      const keep = runs <= 4 ? BASIC.raceWeekKeepFew : FM_2Q.raceWeekKeep;
      for (const d of keep.slice(0, runs)) {
        const date = addDays(input.raceDate, -d);
        if (d === FM_2Q.raceWeekQ2Day) {
          const q = fmSession(BASIC_RACE.q2, { paces, longCapKm: Infinity });
          // The shared cell builder calls it a rest; Table 14.2 prints 2:00 W, the one before the last E too.
          const steps = q.kind === 'easy' ? [] : q.steps.flatMap((s): Step[] => (s.recoveryS ? [{ ...s, ...timedRecovery('walk', s.recoveryS, paces.E.slow) }, step('W', s.recoveryS / 60, paces)] : [s]));
          if (q.kind !== 'easy') sessions.push({ date, kind: q.kind, steps });
        } else {
          const min = BASIC_RACE.minutes[d as keyof typeof BASIC_RACE.minutes] ?? BASIC.sixthRunMin;
          sessions.push(...bookEasyRun(date, kmForMinutes(min, paces.E.slow), minE, min * 60));
        }
      }
    } else {
      // Book weeks lie on one line of dates: this calendar week holds days of book week `w` and, from its next long-run day on, of `w` − 1.
      const placed = [w, w - 1].filter((b) => b > 1).flatMap((b): [IsoDate, BasicCell][] => {
        const book = bookWeek(b);
        const on = (days: number) => addDays(q1DateOf(b, input), days);
        if ('q1' in book) return [[on(0), book.q1], [on(FM_2Q.q2AfterQ1Days), book.q2]];
        const days = b === 10 ? BASIC.daysWeek10 : BASIC.days;
        return BASIC.letters[runs].map((l) => [on(days[l]), book[l]]);
      }).filter(([d]) => d >= winStart && d < addDays(winStart, 7));
      for (const [date, cell] of placed) sessions.push(capLong(session(date, cell, paces), sessions.filter((s) => s.date >= cw.start)));
      const taken = new Set(sessions.map((s) => s.date));
      const free = Array.from({ length: 7 }, (_, i) => addDays(winStart, i)).filter((d) => !taken.has(d));
      // 6th run (weeks 18–10): a run/walk A is repeated (B when A holds T: wk 13–12's run/walk); else 30 min E (CHOSEN).
      for (const d of easyDays(free, q1DateOf(w, input), runs - sessions.length)) {
        const b = daysBetween(q1DateOf(w, input), d) < 7 ? w : w - 1;
        const book = b > 1 ? bookWeek(b) : undefined;
        const sixth = book && 'A' in book && hasWalk(book.A) ? (hasTOrM(book.A) ? book.B : book.A) : undefined;
        sessions.push(sixth ? session(d, sixth, paces) : easy(d, BASIC.sixthRunMin, paces));
      }
    }

    // A partial first week keeps only its own days (as generateFm); the day the plan is made is never hard (owner 2026-12-21).
    sessions.splice(0, sessions.length, ...sessions.filter((s) => s.date >= cw.start && s.date <= end)
      .map((s) => (s.date === input.today && s.kind !== 'easy' ? easy(s.date, BASIC.sixthRunMin, paces) : s)));
    done.push(...sessions);
    const km = Math.floor(sessions.reduce((a, s) => a + sessionKm(s), 0));
    if (w === 1) sessions.push(fmRaceSession(input.raceDate));
    sessions.sort((a, b) => a.date.localeCompare(b.date));
    const phase = w > BASIC.nativeWeeks ? 'I' : 'II';
    weeks.push({ index: cw.index, phase, start: cw.start, days: cw.days, km, recovery: false, taper: w <= FM_2Q.taperFromWeek, sessions, vdot: input.vdot });
  }

  const plan = fmPlanOf('basic', input.raceDate, weeks, Math.max(...weeks.map((wk) => wk.km)));
  return mOverCap(plan) ? { ...plan, warnings: ['mOverCap'] } : plan;
};
