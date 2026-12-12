import { pacesForVdot } from '../paces';
import { DAY_PATTERN, LONG_RUN, PHASE_Q, Q_PER_WEEK, QUALITY_LIMITS, SESSION_TEMPLATES as T, TAPER, VOLUME } from '../rules';
import { planCalendar, type CalendarWeek } from './calendar';
import { addDays, daysBetween, sessionKm, weekday } from './dates';
import { validatePlanInput } from './input';
import { floorTo, longRunKm, qualityFastKm } from './limits';
import { phaseLengths, phaseOfWeek } from './phases';
import { applyPostTestRecovery, midPlanTest, weekPattern } from './schedule';
import { easyRun, longRun, qualitySession, testSession } from './templates';
import type { Plan, PlanInput, Session, Week, Weekday } from './types';
import { maxQualityPerWeek } from './validate';
import { peakKm, weeklyKm } from './volume';

/** Race distance of each goal. */
export const RACE_M = { HM: 21097.5, FM: 42195 } as const;
type QZone = 'T' | 'I' | 'R';
type Slot = { zone: QZone; share: number };

const shift = (day: Weekday, offset: number) => (((day + offset) % 7) + 7) % 7 as Weekday;

/**
 * E runs on `days` sharing what is left of `km` (D2t): even split rounded down to 0.5 km, at most `maxKm` each
 * (the long run); while a run would be under 3 km, drop the last one (it becomes a rest day).
 */
const easyFill = (remaining: number, days: { date: string; strides: boolean }[], maxKm = Infinity): Session[] => {
  const runs = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let per = 0;
  while (runs.length) {
    per = floorTo(Math.min(remaining / runs.length, maxKm), T.easyRoundKm);
    if (per >= T.minEasyRunKm) break;
    runs.pop();
  }
  return runs.map((r) => ({ date: r.date, kind: 'easy', steps: easyRun(per, r.strides) }));
};

/**
 * The training plan from today to race day (spec 7.3): calendar → phases → weekly km → each week's Q types,
 * day pattern, templates and E km → test week and post-test recovery → race week. Call it only after
 * `validatePlanInput` returns `[]`; it throws otherwise.
 */
export const generatePlan = (input: PlanInput): Plan => {
  const errors = validatePlanInput(input);
  if (errors.length) throw new Error(`Invalid plan input: ${errors.join(', ')}`);

  const { goal, runsPerWeek: runs, longRunDay: L, currentKmPerWeek: currentKm } = input;
  const paces = pacesForVdot(input.vdot);
  const cal = planCalendar(input.today, input.raceDate);
  const n = cal.weeks.length;
  // The peak only depends on weeks before Phase IV, which the low-base shift does not change.
  const plain = phaseLengths(n, goal, false);
  const peak = peakKm(currentKm, runs, plain.I + plain.II + plain.III);
  // Low base against the runs/week cap: the staircase peak grows from current km, so it can never be 2× it.
  const lengths = phaseLengths(n, goal, currentKm < VOLUME.lowBaseFraction * VOLUME.peakCapKm[runs]);
  const test = midPlanTest(goal, n);
  const kms = weeklyKm({ currentKm, runsPerWeek: runs, goal, lengths, weekDays: cal.weeks.map((w) => w.days), testWeek: test.week });
  // HM long-run T rep: 10 min at the creation T pace, as distance rounded to 100 m (D2o).
  const hmTRepM = Math.round((T.hmLongT.durationS / paces.T) * 10) * 100;
  const hmLongTKm = (T.hmLongT.reps * hmTRepM) / 1000;
  const longs: Session[] = [];

  /** Long-run cap with the longest run of the previous 30 days (the input's run counts while within 30 days). */
  const longCap = (date: string, weekKm: number) => {
    const recent = longs.filter((s) => daysBetween(s.date, date) <= LONG_RUN.recentDays).map(sessionKm);
    if (daysBetween(input.today, date) <= LONG_RUN.recentDays) recent.push(input.longestRunKm);
    const longest = recent.length ? Math.max(...recent) : input.longestRunKm;
    return longRunKm({ weekKm, eSlowSecPerKm: paces.E.slow, longestRecentKm: longest });
  };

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
      const r = weekday(input.raceDate) as Weekday;
      slots = [{ zone: 'T', share: T.taperQShare }];
      qDays = [shift(r, -T.raceWeekQDaysBefore)];
      easyDays = weekPattern(r, runs, 1).easy;
      sessions.push({ date: input.raceDate, kind: 'race', steps: [{ zone: 'race', distanceM: RACE_M[goal] }] });
    } else if (isTest) {
      const p = weekPattern(L, runs, 2);
      const light = shift(L, -T.lightQDaysBeforeTest);
      if (phase !== 'I') {
        slots = [{ zone: 'T', share: T.testLightQShare }];
        qDays = [light];
      }
      easyDays = [...p.easy, ...p.q.filter((d) => !qDays.includes(d))];
      if (inWeek(L)) sessions.push({ date: dateOf(L), kind: 'test', steps: testSession(test.distanceM) });
    } else {
      if (taper) slots = Array.from({ length: Q_PER_WEEK[runs].taper }, () => ({ zone: 'T' as const, share: T.taperQShare }));
      else if (phase === 'II' || phase === 'III' || phase === 'IV') {
        slots = PHASE_Q.zones[phase].map((zone, i) => ({ zone, share: phase === 'IV' && i === 1 && goal === 'HM' ? T.hmPhaseIVIShare : 1 }));
      }
      if (!taper && phase !== 'I' && phase !== 'pre') slots = slots.slice(0, Q_PER_WEEK[runs][phase]);
      if (recovery || phase === 'I') slots = [];
      // FM from Phase III: the long run with M is one of the Qs (spec 7.3, D2n).
      if (goal === 'FM' && slots.length && !taper && (phase === 'III' || phase === 'IV')) mShare = phase === 'III' ? T.fmLongM.III : T.fmLongM.IV;
      hmLongT = goal === 'HM' && phase === 'IV' && !taper && !recovery;

      // Long run first: whether the FM long run carries M decides how many Q sessions remain.
      let longKm = inWeek(L) ? longCap(dateOf(L), km) : 0;
      if (cw.index === 1 && cw.days < 7) longKm = Math.min(longKm, input.longestRunKm);
      const mKm = mShare ? Math.floor(Math.min(mShare * longKm, qualityFastKm('M', km, paces.M) ?? 0)) : 0;
      if (mKm >= 1) slots = slots.slice(0, slots.length - 1);
      qDays = (slots.length === 2 ? DAY_PATTERN.twoQ : slots.length === 1 ? DAY_PATTERN.oneQ : []).map((o) => shift(L, o));
      easyDays = weekPattern(L, runs, slots.length as 0 | 1 | 2).easy;
      // HM Phase IV: 2 × T at the end if the T limit and the 80% easy share allow them.
      const plannedHard = slots.reduce((sum, s) => sum + (qualityFastKm(s.zone, km, paces[s.zone]) ?? 0) * s.share, 0);
      const withT =
        hmLongT &&
        hmLongTKm <= QUALITY_LIMITS.T.share * km &&
        plannedHard + hmLongTKm <= (1 - QUALITY_LIMITS.minEasyShare) * km &&
        longKm > hmLongTKm + (T.hmLongT.jogM * (T.hmLongT.reps - 1)) / 1000;
      if (longKm > 0) {
        const steps = mKm >= 1 ? longRun(longKm, { mKm }) : withT ? longRun(longKm, { hmTRepM }) : longRun(longKm, {});
        const long: Session = { date: dateOf(L), kind: 'long', steps };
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
    if (phase === 'I' && lengths.I >= T.phaseIStrides.minPhaseIWeeks) {
      eRuns.sort((a, b) => a.date.localeCompare(b.date)).slice(0, T.phaseIStrides.runs).forEach((r) => (r.strides = true));
    }
    const used = sessions.filter((s) => s.kind !== 'race').reduce((sum, s) => sum + sessionKm(s), 0);
    // E ≤ the long run (this week's, else the last one, else the input's longest run). Week.km stays the planned
    // km every limit is computed from; the E cap only leaves the excess unrun.
    const ref = sessions.find((s) => s.kind === 'long') ?? longs.at(-1);
    sessions.push(...easyFill(km - used, eRuns, T.easyMaxOfLongRun * (ref ? sessionKm(ref) : input.longestRunKm)));
    sessions.sort((a, b) => a.date.localeCompare(b.date));
    return { index: cw.index, phase, start: cw.start, days: cw.days, km, recovery, taper, test: isTest, sessions };
  };

  const weeks: Week[] = [];
  if (cal.week0) {
    // Week 0 (D2d): E only, on its last days, strides from the 3rd run.
    const { start, days } = cal.week0;
    const count = Math.max(1, Math.round((runs * days) / 7));
    const km = Math.floor((currentKm * days) / 7);
    const runDays = Array.from({ length: Math.min(count, days) }, (_, i) => ({
      date: addDays(start, days - Math.min(count, days) + i),
      strides: i + 1 >= T.week0StridesFromRun,
    }));
    const sessions = easyFill(km, runDays, T.easyMaxOfLongRun * input.longestRunKm);
    weeks.push({ index: 0, phase: 'pre', start, days, km, recovery: false, taper: false, test: false, sessions });
  }
  cal.weeks.forEach((cw, i) => weeks.push(buildWeek(cw, kms[i] ?? 0)));

  // A race before Sunday: the 7 days before it are race week too (owner 2026-12-11). Last week's long run and Qs
  // there become E runs of race-week size; the short Q moves to race − 4 if that week has room for it.
  const windowStart = addDays(input.raceDate, -6);
  const raceWeekKm = Math.floor((TAPER.percent[goal].at(-1) ?? 1) * peak);
  const easyKm = Math.max(T.minEasyRunKm, floorTo(raceWeekKm / runs, T.easyRoundKm));
  const qDate = addDays(input.raceDate, -T.raceWeekQDaysBefore);
  const guarded = weeks.map((w) => {
    if (w.index !== n - 1 || weekday(input.raceDate) === 6) return w;
    const sessions = w.sessions.map((s): Session =>
      s.date >= windowStart && (s.kind === 'long' || s.kind === 'quality') ? { date: s.date, kind: 'easy', steps: easyRun(Math.min(easyKm, sessionKm(s)), false) } : s,
    );
    const fast = (qualityFastKm('T', raceWeekKm, paces.T) ?? 0) * T.taperQShare;
    const target = sessions.findIndex((s) => s.date === qDate);
    if (target >= 0 && fast >= QUALITY_LIMITS.floorKm.T && sessions.filter((s) => s.kind === 'quality').length < maxQualityPerWeek(w, runs)) {
      sessions[target] = { date: qDate, kind: 'quality', steps: qualitySession('T', fast, paces.T) };
    }
    return { ...w, sessions };
  });
  // Across a week boundary the day pattern can change (1 Q at L+3, then 2 Q at L+4): a Q next to another hard day
  // becomes an E run.
  const HARD = new Set<Session['kind']>(['quality', 'long', 'test', 'race']);
  const hardDates = new Set(guarded.flatMap((w) => w.sessions.filter((s) => HARD.has(s.kind)).map((s) => s.date)));
  for (const w of guarded) {
    w.sessions = w.sessions.map((s) => {
      if (s.kind !== 'quality' || !(hardDates.has(addDays(s.date, -1)) || hardDates.has(addDays(s.date, 1)))) return s;
      hardDates.delete(s.date);
      return { date: s.date, kind: 'easy', steps: easyRun(sessionKm(s), false) };
    });
  }
  const testDate = guarded.find((w) => w.test)?.sessions.find((s) => s.kind === 'test')?.date;
  const recovered = testDate ? applyPostTestRecovery(guarded, testDate, test.distanceM) : guarded;

  // Last pass on every week, after all conversions above: E ≤ the long run (this week's, else the last one, else
  // the input's longest run) and ≤ race-week size in the 7 days before the race; under 3 km the run is dropped, then ≥ 80% easy of what is run: drop the HM
  // long-run T, then shrink the last Q one rep at a time (below its floor it becomes E + strides).
  let lastLong: Session | undefined;
  const final = recovered.map((w) => {
    const long = w.sessions.find((s) => s.kind === 'long');
    const cap = T.easyMaxOfLongRun * sessionKm(long ?? lastLong ?? { date: '', kind: 'easy', steps: [{ zone: 'E', distanceM: input.longestRunKm * 1000 }] });
    lastLong = long ?? lastLong;
    // In the 7 days before the race, E runs are race-week size too (owner 2026-12-12).
    const capOf = (s: Session) => (s.date >= windowStart && s.date < input.raceDate ? Math.min(cap, easyKm) : cap);
    const toEasy = (s: Session, strides: boolean): Session | null => {
      const km = floorTo(Math.min(sessionKm(s), capOf(s)), T.easyRoundKm);
      return km < T.minEasyRunKm ? null : { date: s.date, kind: 'easy', steps: easyRun(km, strides) };
    };
    let sessions = w.sessions
      .map((s) => (s.kind === 'easy' && sessionKm(s) > capOf(s) ? toEasy(s, s.steps.some((st) => st.durationS)) : { ...s }))
      .filter((s): s is Session => s !== null);
    const tooHard = () => {
      const counted = sessions.filter((s) => s.kind !== 'test' && s.kind !== 'race');
      const total = counted.reduce((sum, s) => sum + sessionKm(s), 0);
      const hardKm = counted.reduce((sum, s) => sum + s.steps.filter((st) => st.zone === 'T' || st.zone === 'I' || st.zone === 'R').reduce((k, st) => k + ((st.distanceM ?? 0) * (st.repeat ?? 1)) / 1000, 0), 0);
      return hardKm > (1 - QUALITY_LIMITS.minEasyShare) * total + 1e-9;
    };
    while (tooHard()) {
      const longT = sessions.find((s) => s.kind === 'long' && s.steps.some((st) => st.zone === 'T'));
      if (longT) {
        longT.steps = longRun(sessionKm(longT), {});
        continue;
      }
      const q = sessions.filter((s) => s.kind === 'quality').at(-1);
      const main = q?.steps[1];
      if (!q || !main || main.zone === 'E' || main.zone === 'M' || main.zone === 'race') break;
      const zone = main.zone;
      const fast = ((main.distanceM ?? 0) * (main.repeat ?? 1)) / 1000 - (main.repeat ? (main.distanceM ?? 0) / 1000 : T.easyRoundKm);
      if (fast >= QUALITY_LIMITS.floorKm[zone]) q.steps = qualitySession(zone, fast, paces.T);
      else {
        const e = toEasy(q, true);
        sessions = sessions.flatMap((s) => (s !== q ? [s] : e ? [e] : []));
      }
    }
    return { ...w, sessions };
  });
  const longKms = final.flatMap((w) => w.sessions.filter((s) => s.kind === 'long').map(sessionKm));
  return { goal, raceDate: input.raceDate, weeks: final, peakKm: peak, maxLongRunKm: longKms.length ? Math.max(...longKms) : 0 };
};
