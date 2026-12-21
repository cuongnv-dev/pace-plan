import { beforeAll, describe, expect, it } from 'vitest';
import {
  addDays, daysBetween, generatePlan, newRuns, pacesForVdot, RACE_DISTANCE_M, raceTimeForVdot, sessionKm, suggestFmPlan, validatePlan, validatePlanInput, vdotUpdate,
  type ConsistentWeeks, type Plan, type PlanInput, type Step, type SyncedRun, type VdotPoint, type Weekday,
} from '../../src/index';

/**
 * Random runner profiles through the whole core (spec 7.1, 7.3, 7.5, 7.6). A failure lists the profile, and the same seed gives it again:
 * `SWEEP_SEED=3 SWEEP_N=20000 npm test --workspace packages/core -- sweep`
 */
declare const process: { env: Record<string, string | undefined> }; // core has no Node types
const env = (name: string, fallback: number): number => Number(process.env[name] ?? fallback);
const N = env('SWEEP_N', 2000);
const SEED = env('SWEEP_SEED', 1);
/** 20,000 profiles need minutes when other work shares the machine. */
const TIMEOUT_MS = Math.max(60_000, N * 30);

/** Seeded random numbers in [0, 1) (mulberry32). */
const seeded = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
};
type Rnd = () => number;
/** Whole number, both ends included. */
const int = (rnd: Rnd, min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
/** One decimal, both ends included. */
const tenth = (rnd: Rnd, min: number, max: number) => int(rnd, Math.round(min * 10), Math.round(max * 10)) / 10;
const pick = <T>(rnd: Rnd, list: readonly T[]): T => list[int(rnd, 0, list.length - 1)] as T;

const profile = (rnd: Rnd): PlanInput => {
  const goal = pick(rnd, ['HM', 'FM'] as const);
  const today = addDays('2026-12-21', int(rnd, 0, 799));
  const currentKmPerWeek = tenth(rnd, goal === 'HM' ? 10 : 20, 200);
  const fastWorkouts6w = pick(rnd, [true, false, undefined]);
  const consistentWeeks = pick<ConsistentWeeks | undefined>(rnd, ['<4', '4-5', '6+', undefined]);
  return {
    goal,
    today,
    raceDate: addDays(today, int(rnd, 84, 182)),
    // The time of a VDOT 30–84.9 runner: always inside the goal bounds.
    goalTimeS: Math.ceil(raceTimeForVdot(RACE_DISTANCE_M[goal], tenth(rnd, 30, 84.9))),
    runsPerWeek: int(rnd, 3, goal === 'HM' ? 7 : 6) as PlanInput['runsPerWeek'],
    longRunDay: int(rnd, 0, 6) as Weekday,
    currentKmPerWeek,
    longestRunKm: tenth(rnd, 5, Math.min(50, currentKmPerWeek)),
    vdot: tenth(rnd, 30, 85),
    ...(fastWorkouts6w === undefined ? {} : { fastWorkouts6w }),
    ...(consistentWeeks === undefined ? {} : { consistentWeeks }),
  };
};

type Offer = { input: PlanInput; plan: Plan };
/** Every plan the app can give this runner: HM one, FM each offered program; `noDefault`: the FM default when it is not offered. */
const offersOf = (p: PlanInput): { offers: Offer[]; noDefault?: string } => {
  const offer = (input: PlanInput): Offer => ({ input, plan: generatePlan(input) });
  if (p.goal === 'HM') return { offers: [offer(p)] };
  const s = suggestFmPlan(p);
  return {
    offers: s.offered.map(({ id }) => offer({ ...p, fmPlan: id })),
    ...(s.offered.some((o) => o.id === s.default) ? {} : { noDefault: s.default }),
  };
};

/** Failing profiles of one check: how many, and the first 20 as JSON. */
type Failures = { failing: number; first: string[] };
const add = (to: Failures, p: PlanInput, problems: unknown[]): void => {
  if (!problems.length) return;
  to.failing++;
  if (to.first.length < 20) to.first.push(JSON.stringify({ profile: p, problems: problems.slice(0, 5) }));
};

/** A step with a wrong number: each one given must be finite and above zero, and a step needs a size. */
const badStep = (s: Step): boolean =>
  (s.distanceM === undefined && s.durationS === undefined) ||
  [s.distanceM, s.durationS, s.repeat].some((n) => n !== undefined && !(Number.isFinite(n) && n > 0)) ||
  !Number.isInteger(s.repeat ?? 1);

/** A rest or jog given between reps must be finite and above zero: the app shows no rest at all for 0. */
const recoveryProblems = ({ plan }: Offer): string[] =>
  plan.weeks.flatMap((w) => w.sessions)
    .filter((s) => s.steps.some(({ recoveryM, recoveryS }) => [recoveryM, recoveryS].some((n) => n !== undefined && !(Number.isFinite(n) && n > 0))))
    .map((s) => `${plan.fmPlan ?? 'HM'}: ${s.date} ${JSON.stringify(s.steps)}`);

const wholeProblems = ({ input, plan }: Offer): string[] => {
  const out: string[] = [];
  const say = (bad: boolean, what: string) => bad && out.push(`${plan.fmPlan ?? 'HM'}: ${what}`);
  const sessions = plan.weeks.flatMap((w) => w.sessions);
  const last = sessions.at(-1);
  say(last?.kind !== 'race' || last.date !== input.raceDate, 'the last session is not the race on race day');
  say(sessions.filter((s) => s.kind === 'race').length !== 1, 'not one race');
  say(new Set(sessions.map((s) => s.date)).size !== sessions.length, 'two sessions on one day');
  say(sessions.some((s) => s.date < input.today), 'a session before today');
  say(sessions.some((s, i) => s.date < (sessions[i - 1]?.date ?? '')), 'sessions out of order');
  let next = input.today;
  for (const w of plan.weeks) {
    const end = addDays(w.start, w.days);
    say(w.start !== next, `week ${w.index} starts ${w.start}, expected ${next}`);
    say(w.sessions.some((s) => s.date < w.start || s.date >= end), `week ${w.index} holds a session of another week`);
    say(!(Number.isFinite(w.km) && w.km >= 0), `week ${w.index} km ${w.km}`);
    say(plan.fmPlan !== 'basic' && w.days >= 7 && w.sessions.length === 0, `week ${w.index} is empty`);
    next = end;
  }
  say(next !== addDays(input.raceDate, 1), 'the weeks do not end on race day');
  for (const s of sessions) say(!s.steps.length || s.steps.some(badStep) || !(sessionKm(s) > 0), `${s.date} ${JSON.stringify(s.steps)}`);
  return out;
};

describe(`core under random runner profiles (seed ${SEED}, ${N} profiles)`, () => {
  const none = (): Failures => ({ failing: 0, first: [] });
  const failures = { input: none(), valid: none(), whole: none(), recovery: none(), same: none() };

  // One pass over the profiles for the tests below: making the plans is the slow part.
  beforeAll(() => {
    const rnd = seeded(SEED);
    for (let i = 0; i < N; i++) {
      const p = profile(rnd);
      const copy = structuredClone(p);
      add(failures.input, p, validatePlanInput(p));
      try {
        const made = offersOf(p);
        const violations = made.offers.flatMap(({ input, plan }) => validatePlan(plan, input).map((v) => ({ plan: plan.fmPlan ?? 'HM', ...v })));
        add(failures.valid, p, [...(made.noDefault ? [`default ${made.noDefault} is not offered`] : []), ...violations]);
        add(failures.whole, p, made.offers.flatMap(wholeProblems));
        add(failures.recovery, p, made.offers.flatMap(recoveryProblems));
        // JSON, not toEqual: much faster, and it is how a plan is stored.
        const same = JSON.stringify(offersOf(p)) === JSON.stringify(made);
        add(failures.same, p, [...(same ? [] : ['two calls differ']), ...(JSON.stringify(p) === JSON.stringify(copy) ? [] : ['input changed'])]);
      } catch (e) {
        add(failures.valid, p, [String(e)]); // the form accepts this runner, so a throw is a failure
      }
    }
  }, TIMEOUT_MS);

  it('only makes profiles the form accepts', () => expect(failures.input).toEqual(none()));
  it('every offered plan is valid', () => expect(failures.valid).toEqual(none()));
  it('every plan is whole', () => expect(failures.whole).toEqual(none()));
  it('every rest between reps lasts some time', () => expect(failures.recovery).toEqual(none()));
  it('is deterministic and does not change its input', () => expect(failures.same).toEqual(none()));

  it('paces are ordered at every VDOT', () => {
    const problems: string[] = [];
    let before: number[] = [];
    for (let v = 300; v <= 850; v++) {
      const { E, M, T, I, R } = pacesForVdot(v / 10);
      const paces = [R, I, T, M, E.fast, E.slow];
      if (!paces.every((x, i) => Number.isFinite(x) && x > (paces[i - 1] ?? 0))) problems.push(`VDOT ${v / 10}: not in order ${paces}`);
      if (before.length && paces.some((x, i) => x > (before[i] as number))) problems.push(`VDOT ${v / 10}: a zone is slower than at ${(v - 1) / 10}`);
      before = paces;
    }
    expect(problems).toEqual([]);
  });

  it('a VDOT update never breaks 7.5', () => {
    const rnd = seeded(SEED);
    const problems: string[] = [];
    const kinds = new Set<string>();
    for (let i = 0; i < 5000; i++) {
      const on = addDays('2026-12-21', int(rnd, 0, 799));
      const before: VdotPoint = {
        vdot: tenth(rnd, 30, 85),
        appliedOn: addDays(on, -int(rnd, 0, 60)),
        resultDate: rnd() < 0.2 ? null : addDays(on, -int(rnd, 0, 120)),
      };
      // Half of the results close to the VDOT in force, where the limits are; not rounded, as a race gives them.
      const vdot = rnd() < 0.5 ? before.vdot + (rnd() - 0.5) * 6 : 30 + rnd() * 55;
      const args = { result: { vdot, date: addDays(on, -int(rnd, 0, 90)) }, badConditions: rnd() < 0.5, before, on };
      const u = vdotUpdate(args);
      kinds.add(u.kind);
      const tenths = 'vdot' in u ? Math.round(u.vdot * 10) - Math.round(before.vdot * 10) : 0;
      const bad =
        (u.kind === 'raise' && (tenths <= 0 || tenths > 20 || daysBetween(before.appliedOn, on) < 21)) ||
        (u.kind === 'lower' && (args.badConditions || tenths >= -10)) ||
        u.kind === 'first';
      if (bad && problems.length < 20) problems.push(JSON.stringify({ args, u }));
    }
    expect(problems).toEqual([]);
    expect([...kinds].sort()).toEqual(['keep', 'lower', 'raise']);
  });

  it('newRuns is idempotent', () => {
    const rnd = seeded(SEED);
    const problems: string[] = [];
    let dropped = 0;
    for (let i = 0; i < 500; i++) {
      const runs = Array.from({ length: int(rnd, 0, 30) }, (_, k): SyncedRun => {
        // Starts within two days, so many runs overlap; some ids come twice.
        const start = Date.UTC(2027, 0, 1) + int(rnd, 0, 2 * 86_400) * 1000;
        const startedAt = new Date(start).toISOString();
        return {
          uuid: `run-${rnd() < 0.1 ? 0 : k}`, startedAt, date: startedAt.slice(0, 10),
          distanceM: int(rnd, 500, 42_195), durationS: int(rnd, 60, 4 * 3600), endedAt: null, avgHr: rnd() < 0.5 ? null : int(rnd, 90, 200),
        };
      });
      const { added: kept } = newRuns([], runs);
      dropped += runs.length - kept.length;
      const again = newRuns(kept, runs);
      if (again.added.length + again.replaced.length && problems.length < 20) problems.push(JSON.stringify(runs));
    }
    expect(problems).toEqual([]);
    expect(dropped).toBeGreaterThan(0);
  });
});
