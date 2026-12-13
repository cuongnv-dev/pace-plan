import { RACE_DISTANCE_M } from '../distances';
import { pacesForVdot, type ZonePaces } from '../paces';
import { DAY_PATTERN, PHASE_Q, Q_PER_WEEK, QUALITY_LIMITS, SESSION_TEMPLATES as TPL, TAPER, VOLUME } from '../rules';
import { planCalendar, type CalendarWeek } from './calendar';
import { addDays, HARD_KINDS, sessionKm, shiftWeekday, SUNDAY, weekday } from './dates';
import { validatePlanInput } from './input';
import { floorTo, longestRecentKm, longRunKm, qualityFastKm } from './limits';
import { phaseLengths, phaseOfWeek } from './phases';
import { applyPostTestRecovery, midPlanTest, weekPattern } from './schedule';
import { easyRun, longRun, qualitySession, testSession } from './templates';
import type { IsoDate, Plan, PlanInput, QualityZone, Session, Week, Weekday } from './types';
import { breaksEasyShare, maxQualityPerWeek } from './validate';
import { peakKm, weeklyKm } from './volume';

type Slot = { zone: QualityZone; share: number };

/** Longest E run allowed: the long run (this week's, else the last one), else the input's longest run. */
const easyCapKm = (longRef: Session | undefined, input: PlanInput): number =>
  TPL.easyMaxOfLongRun * (longRef ? sessionKm(longRef) : input.longestRunKm);

/**
 * E runs on `days` sharing what is left of `km` (D2t): even split rounded down to 0.5 km, at most `maxKm` each
 * (the long run); while a run would be under 3 km, drop the last one (it becomes a rest day).
 */
const easyFill = (remaining: number, days: { date: string; strides: boolean }[], maxKm = Infinity): Session[] => {
  const runs = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let per = 0;
  while (runs.length) {
    per = floorTo(Math.min(remaining / runs.length, maxKm), TPL.easyRoundKm);
    if (per >= TPL.minEasyRunKm) break;
    runs.pop();
  }
  return runs.map((r) => ({ date: r.date, kind: 'easy', steps: easyRun(per, r.strides) }));
};

/** Race-week size: the 7 days before the race hold E runs of this size at most (owner 2026-12-11/12). */
type RaceWindow = { start: IsoDate; raceWeekKm: number; easyKm: number };

/** Week 0 (D2d): E only, on its last days, strides from the 3rd run. */
const buildWeek0 = ({ start, days }: { start: IsoDate; days: number }, input: PlanInput): Week => {
  const count = Math.min(days, Math.max(1, Math.round((input.runsPerWeek * days) / 7)));
  const km = Math.floor((input.currentKmPerWeek * days) / 7);
  const runDays = Array.from({ length: count }, (_, i) => ({
    date: addDays(start, days - count + i),
    strides: i + 1 >= TPL.week0StridesFromRun,
  }));
  const sessions = easyFill(km, runDays, easyCapKm(undefined, input));
  return { index: 0, phase: 'pre', start, days, km, recovery: false, taper: false, test: false, sessions };
};

/**
 * A race before Sunday: the 7 days before it are race week too (owner 2026-12-11). The previous week's long run
 * and Qs there become E runs of race-week size; the short Q moves to race − 4 if that week has room for it.
 */
const applyRaceWindow = (weeks: Week[], input: PlanInput, window: RaceWindow, paces: ZonePaces): Week[] => {
  const n = weeks.at(-1)?.index ?? 0;
  const qDate = addDays(input.raceDate, -TPL.raceWeekQDaysBefore);
  return weeks.map((w) => {
    if (w.index !== n - 1 || weekday(input.raceDate) === SUNDAY) return w;
    const sessions = w.sessions.map((s): Session =>
      s.date >= window.start && (s.kind === 'long' || s.kind === 'quality')
        ? { date: s.date, kind: 'easy', steps: easyRun(Math.min(window.easyKm, sessionKm(s)), false) }
        : s,
    );
    const fast = (qualityFastKm('T', window.raceWeekKm, paces.T) ?? 0) * TPL.taperQShare;
    const target = sessions.findIndex((s) => s.date === qDate);
    const room = sessions.filter((s) => s.kind === 'quality').length < maxQualityPerWeek(w, input.runsPerWeek);
    if (target >= 0 && fast >= QUALITY_LIMITS.floorKm.T && room) {
      sessions[target] = { date: qDate, kind: 'quality', steps: qualitySession('T', fast, paces.T) };
    }
    return { ...w, sessions };
  });
};

/**
 * Across a week boundary the day pattern can change (1 Q at long + 3, then 2 Q at long + 4): a Q next to another
 * hard day becomes an E run.
 */
const breakAdjacentQ = (weeks: Week[]): Week[] => {
  const hardDates = new Set(weeks.flatMap((w) => w.sessions.filter((s) => HARD_KINDS.includes(s.kind)).map((s) => s.date)));
  return weeks.map((w) => ({
    ...w,
    sessions: w.sessions.map((s): Session => {
      if (s.kind !== 'quality' || !(hardDates.has(addDays(s.date, -1)) || hardDates.has(addDays(s.date, 1)))) return s;
      hardDates.delete(s.date);
      return { date: s.date, kind: 'easy', steps: easyRun(sessionKm(s), false) };
    }),
  }));
};

/**
 * Last pass on every week, after all conversions: E ≤ the long run (this week's, else the last one, else the
 * input's longest run) and ≤ race-week size in the 7 days before the race; under 3 km the run is dropped. Then
 * ≥ 80% easy of what is run: drop the HM long-run T, then shrink the last Q one rep at a time (below its floor it
 * becomes E + strides).
 */
const capEasyAndRepairShare = (weeks: Week[], input: PlanInput, window: RaceWindow, paces: ZonePaces): Week[] => {
  let lastLong: Session | undefined;
  return weeks.map((w) => {
    const long = w.sessions.find((s) => s.kind === 'long');
    const longRef = long ?? lastLong;
    const cap = easyCapKm(longRef, input);
    lastLong = longRef;
    // In the 7 days before the race, E runs are race-week size too (owner 2026-12-12).
    const capOf = (s: Session) => (s.date >= window.start && s.date < input.raceDate ? Math.min(cap, window.easyKm) : cap);
    const toEasy = (s: Session, strides: boolean): Session | null => {
      const km = floorTo(Math.min(sessionKm(s), capOf(s)), TPL.easyRoundKm);
      return km < TPL.minEasyRunKm ? null : { date: s.date, kind: 'easy', steps: easyRun(km, strides) };
    };
    let sessions = w.sessions
      .map((s) => (s.kind === 'easy' && sessionKm(s) > capOf(s) ? toEasy(s, s.steps.some((st) => st.durationS)) : { ...s }))
      .filter((s): s is Session => s !== null);
    while (breaksEasyShare(sessions)) {
      const longT = sessions.find((s) => s.kind === 'long' && s.steps.some((st) => st.zone === 'T'));
      if (longT) {
        longT.steps = longRun(sessionKm(longT), {});
        continue;
      }
      const q = sessions.filter((s) => s.kind === 'quality').at(-1);
      const main = q?.steps[1];
      if (!q || !main || main.zone === 'E' || main.zone === 'M' || main.zone === 'race') break;
      const zone = main.zone;
      // One rep less (a continuous T run: 0.5 km less).
      const fast = ((main.distanceM ?? 0) * (main.repeat ?? 1)) / 1000 - (main.repeat ? (main.distanceM ?? 0) / 1000 : TPL.easyRoundKm);
      if (fast >= QUALITY_LIMITS.floorKm[zone]) q.steps = qualitySession(zone, fast, paces.T);
      else {
        const e = toEasy(q, true);
        sessions = sessions.flatMap((s) => (s !== q ? [s] : e ? [e] : []));
      }
    }
    return { ...w, sessions };
  });
};

/**
 * The training plan from today to race day (spec 7.3): calendar → phases → weekly km → each week's Q types,
 * day pattern, templates and E km → test week and post-test recovery → race week. Call it only after
 * `validatePlanInput` returns `[]`; it throws otherwise.
 */
export const generatePlan = (input: PlanInput): Plan => {
  const errors = validatePlanInput(input);
  if (errors.length) throw new Error(`Invalid plan input: ${errors.join(', ')}`);

  const { goal, runsPerWeek: runs, longRunDay, currentKmPerWeek: currentKm } = input;
  const paces = pacesForVdot(input.vdot);
  const calendar = planCalendar(input.today, input.raceDate);
  const n = calendar.weeks.length;
  // The peak only depends on weeks before Phase IV, which the low-base shift does not change.
  const plainLengths = phaseLengths(n, goal, false);
  const peak = peakKm(currentKm, runs, plainLengths.I + plainLengths.II + plainLengths.III);
  // Low base against the runs/week cap: the staircase peak grows from current km, so it can never be 2× it.
  const lengths = phaseLengths(n, goal, currentKm < VOLUME.lowBaseFraction * VOLUME.peakCapKm[runs]);
  const test = midPlanTest(goal, n);
  const weekKms = weeklyKm({ currentKm, runsPerWeek: runs, goal, lengths, weekDays: calendar.weeks.map((w) => w.days), testWeek: test.week });
  const { durationS, repRoundM } = TPL.hmLongT;
  const hmTRepM = Math.round((durationS / paces.T) * (1000 / repRoundM)) * repRoundM;
  const hmLongTKm = (TPL.hmLongT.reps * hmTRepM) / 1000;
  const longs: Session[] = [];

  /** Long-run cap with the longest run of the previous 30 days. */
  const longCap = (date: string, weekKm: number) =>
    longRunKm({ weekKm, eSlowSecPerKm: paces.E.slow, longestRecentKm: longestRecentKm(longs, date, input) });

  const buildWeek = (cw: CalendarWeek, km: number): Week => {
    const phase = phaseOfWeek(lengths, cw.index);
    const isRace = cw.index === n;
    const isTest = cw.index === test.week;
    const taper = n - cw.index < lengths.taper;
    const recovery = cw.index % VOLUME.recoveryEvery === 0 && !taper && !isTest;
    const first = weekday(cw.start);
    const inWeek = (d: Weekday) => d >= first && d < first + cw.days;
    const dateOf = (d: Weekday) => addDays(cw.start, d - first);

    // Q slots in day order, and the day pattern (D2p, q, r, s, g).
    let slots: Slot[] = [];
    let qDays: Weekday[] = [];
    let easyDays: Weekday[];
    let mShare = 0;
    let hmLongT = false;
    const sessions: Session[] = [];
    if (isRace) {
      const raceDay = weekday(input.raceDate);
      slots = [{ zone: 'T', share: TPL.taperQShare }];
      qDays = [shiftWeekday(raceDay, -TPL.raceWeekQDaysBefore)];
      easyDays = weekPattern(raceDay, runs, 1).easy;
      sessions.push({ date: input.raceDate, kind: 'race', steps: [{ zone: 'race', distanceM: RACE_DISTANCE_M[goal] }] });
    } else if (isTest) {
      const p = weekPattern(longRunDay, runs, 2);
      const light = shiftWeekday(longRunDay, -TPL.lightQDaysBeforeTest);
      if (phase !== 'I') {
        slots = [{ zone: 'T', share: TPL.testLightQShare }];
        qDays = [light];
      }
      easyDays = [...p.easy, ...p.q.filter((d) => !qDays.includes(d))];
      if (inWeek(longRunDay)) sessions.push({ date: dateOf(longRunDay), kind: 'test', steps: testSession(test.distanceM) });
    } else {
      if (taper) slots = Array.from({ length: Q_PER_WEEK[runs].taper }, () => ({ zone: 'T' as const, share: TPL.taperQShare }));
      else if (phase === 'II' || phase === 'III' || phase === 'IV') {
        slots = PHASE_Q.zones[phase].map((zone, i) => ({ zone, share: phase === 'IV' && i === 1 && goal === 'HM' ? TPL.hmPhaseIVIShare : 1 }));
      }
      if (!taper && phase !== 'I' && phase !== 'pre') slots = slots.slice(0, Q_PER_WEEK[runs][phase]);
      if (recovery || phase === 'I') slots = [];
      // FM from Phase III: the long run with M is one of the Qs (spec 7.3, D2n).
      if (goal === 'FM' && slots.length && !taper && (phase === 'III' || phase === 'IV')) mShare = phase === 'III' ? TPL.fmLongM.III : TPL.fmLongM.IV;
      hmLongT = goal === 'HM' && phase === 'IV' && !taper && !recovery;

      // Long run first: whether the FM long run carries M decides how many Q sessions remain.
      let longKm = inWeek(longRunDay) ? longCap(dateOf(longRunDay), km) : 0;
      if (cw.index === 1 && cw.days < 7) longKm = Math.min(longKm, input.longestRunKm);
      const mKm = mShare ? Math.floor(Math.min(mShare * longKm, qualityFastKm('M', km, paces.M) ?? 0)) : 0;
      if (mKm >= 1) slots = slots.slice(0, slots.length - 1);
      qDays = (slots.length === 2 ? DAY_PATTERN.twoQ : slots.length === 1 ? DAY_PATTERN.oneQ : []).map((o) => shiftWeekday(longRunDay, o));
      easyDays = weekPattern(longRunDay, runs, slots.length as 0 | 1 | 2).easy;
      // HM Phase IV: 2 × T at the end if the T limit and the 80% easy share allow them.
      const plannedHard = slots.reduce((sum, s) => sum + (qualityFastKm(s.zone, km, paces[s.zone]) ?? 0) * s.share, 0);
      const withT =
        hmLongT &&
        hmLongTKm <= QUALITY_LIMITS.T.share * km &&
        plannedHard + hmLongTKm <= (1 - QUALITY_LIMITS.minEasyShare) * km &&
        longKm > hmLongTKm + (TPL.hmLongT.jogM * (TPL.hmLongT.reps - 1)) / 1000;
      if (longKm > 0) {
        const steps = mKm >= 1 ? longRun(longKm, { mKm }) : withT ? longRun(longKm, { hmTRepM }) : longRun(longKm, {});
        const long: Session = { date: dateOf(longRunDay), kind: 'long', steps };
        sessions.push(long);
        longs.push(long);
      }
    }

    // Q sessions; below the floor they become E + strides (spec 7.3 floors).
    const eRuns = easyDays.filter(inWeek).map((d) => ({ date: dateOf(d), strides: false }));
    slots.forEach((slot, i) => {
      const day = qDays[i];
      if (day === undefined || !inWeek(day)) return;
      const limit = qualityFastKm(slot.zone, km, paces[slot.zone]);
      const fast = limit === null ? null : limit * slot.share;
      if (fast === null || fast < QUALITY_LIMITS.floorKm[slot.zone]) eRuns.push({ date: dateOf(day), strides: true });
      else sessions.push({ date: dateOf(day), kind: 'quality', steps: qualitySession(slot.zone, fast, paces.T) });
    });
    // Phase I longer than 3 weeks: strides on 3 E runs a week.
    if (phase === 'I' && lengths.I >= TPL.phaseIStrides.minPhaseIWeeks) {
      eRuns.sort((a, b) => a.date.localeCompare(b.date)).slice(0, TPL.phaseIStrides.runs).forEach((r) => (r.strides = true));
    }
    const used = sessions.filter((s) => s.kind !== 'race').reduce((sum, s) => sum + sessionKm(s), 0);
    // E ≤ the long run (this week's, else the last one, else the input's longest run). Week.km stays the planned
    // km every limit is computed from; the E cap only leaves the excess unrun.
    const longRef = sessions.find((s) => s.kind === 'long') ?? longs.at(-1);
    sessions.push(...easyFill(km - used, eRuns, easyCapKm(longRef, input)));
    sessions.sort((a, b) => a.date.localeCompare(b.date));
    return { index: cw.index, phase, start: cw.start, days: cw.days, km, recovery, taper, test: isTest, sessions };
  };



  const weeks: Week[] = calendar.week0 ? [buildWeek0(calendar.week0, input)] : [];
  calendar.weeks.forEach((cw, i) => weeks.push(buildWeek(cw, weekKms[i] ?? 0)));

  const raceWeekKm = Math.floor((TAPER.percent[goal].at(-1) ?? 1) * peak);
  const window: RaceWindow = {
    start: addDays(input.raceDate, -6),
    raceWeekKm,
    easyKm: Math.max(TPL.minEasyRunKm, floorTo(raceWeekKm / runs, TPL.easyRoundKm)),
  };
  const spaced = breakAdjacentQ(applyRaceWindow(weeks, input, window, paces));
  const testDate = spaced.find((w) => w.test)?.sessions.find((s) => s.kind === 'test')?.date;
  const recovered = testDate ? applyPostTestRecovery(spaced, testDate, test.distanceM) : spaced;
  const final = capEasyAndRepairShare(recovered, input, window, paces);
  const longKms = final.flatMap((w) => w.sessions.filter((s) => s.kind === 'long').map(sessionKm));
  return { goal, raceDate: input.raceDate, weeks: final, peakKm: peak, maxLongRunKm: longKms.length ? Math.max(...longKms) : 0 };
};
