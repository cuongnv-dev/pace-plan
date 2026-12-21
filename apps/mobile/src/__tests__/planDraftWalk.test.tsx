import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import {
  addDays, checkMinimums, completeLongestRun, formatKm, formatOneDecimal, generatePlan, goalCheck, parseDuration, planVolume, RACE_DISTANCE_M,
  shownVdot, trainingWeekCount, type FmPlanId, type Plan, type PlanInput, type RaceResult,
} from '@paceplan/core';
import { router } from 'expo-router';
import { act, cleanup, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Alert, AppState } from 'react-native';

import { signInWithGoogle } from '@/auth/auth';
import { onSessionForgotten, storedSession, supabase } from '@/auth/supabase';
import { formatDuration } from '@/components';
import { setPendingResult } from '@/data/pendingResult';
import type { Profile } from '@/data/planApi';
import { clearPlanDraft } from '@/data/planDraft';
import { fromPlanRows, toPlanRows } from '@/data/planRows.logic';
import { planSummary } from '@/data/planSummary.logic';
import i18n from '@/i18n';
import { fromIsoDate, toIsoDate } from '@/i18n/isoDate';

// Random walks through create-plan and what surrounds it: real routes, screens and hooks over a database in memory.
// The pending result and the plan draft live outside React, so a model of what the runner last typed and confirmed is
// compared with what each screen shows and with what is stored. Each walk ends at its first broken rule.
//   WALKS=500 WALK_SEED=1000 npx jest planDraftWalk -t walks     other seeds
//   WALK_AVOID=A1,A28,A67,late,stack,info,first                        go on past these defects, to look behind them
//   WALK_LOG=file                                                one JSON line per walk
jest.mock('@/auth/auth', () => ({ ...jest.requireActual('@/auth/auth'), signInWithGoogle: jest.fn() }));

jest.setTimeout(30_000); // a replay renders the whole app many times
const { appendFileSync } = jest.requireActual<{ appendFileSync(file: string, text: string): void }>('node:fs');
const WALKS = Number(process.env.WALKS ?? 100);
const FIRST_SEED = Number(process.env.WALK_SEED ?? 1);
const AVOID = (process.env.WALK_AVOID ?? '').split(',');
const START = '2026-12-21';
const t = i18n.t.bind(i18n) as unknown as (key: string, params?: object) => string;
const must = <T,>(x: T | null | undefined): T => {
  if (x == null) throw new Error('missing');
  return x;
};

// ---------------------------------------------------------------- the database

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- rows of six tables
type FaultKind = 'before' | 'after' | 'server' | 'offline' | 'drop';
/**
 * Hits the n-th request from now: `before` never arrives, `after` is done but its answer is lost, `server` is refused.
 * `offline` and `drop` are `before` and `after` with no network for the rest of the action.
 */
type Fault = [n: number, kind: FaultKind] | null;
type Db = Record<'results' | 'vdot_history' | 'plans' | 'planned_sessions' | 'profiles' | 'run_logs', Row[]>;
let db: Db;
let user: string | null;
let fault: Fault;
let nextId: number;
let version: number; // of the stored data
let readVersion: number; // what the app has read last
let requests: string[];

const mine = (table: keyof Db) => db[table].filter((r) => r.user_id === user);
const newestVdot = () => [...mine('vdot_history')].sort((a, b) => b.applied_at.localeCompare(a.applied_at) || b.id - a.id)[0] as Row | undefined;
const activePlan = () => mine('plans').find((p) => p.status === 'active');
const storedProfile = () => mine('profiles')[0] as Row | undefined;

/** Runs `job` as one request, with the armed fault. */
async function request(name: string, job: () => { data?: unknown; error?: object; status?: number }) {
  await Promise.resolve();
  requests.push(name);
  let kind = fault && --fault[0] <= 0 ? fault[1] : null;
  if (kind === 'drop') kind = fault?.[0] === 0 ? 'after' : 'before';
  else if (kind === 'offline') kind = 'before';
  else if (fault && fault[0] < 0) kind = null;
  const lost = { data: null, error: { message: 'offline' }, status: 0 };
  if (kind === 'before') return lost;
  if (kind === 'server') return { data: null, error: { code: 'XX000' }, status: 500 };
  const done = { data: null, error: null, status: 200, ...job() };
  return kind === 'after' ? lost : done;
}

const NO_PROFILE_ROW = { display_name: null, birth_year: null, sex: null, weight_kg: null, height_cm: null }; // columns that an insert leaves out
const from = (table: keyof Db) => {
  let op = 'select';
  let body: Row = {};
  let single = false;
  const where: ((r: Row) => boolean)[] = [];
  const run = () => {
    if (user === null || (body.user_id && body.user_id !== user)) return { error: { code: '42501' }, status: 403 };
    const rows = mine(table).filter((r) => where.every((w) => w(r)));
    if (op !== 'select') version++;
    if (op === 'insert') {
      const row = { id: nextId++, applied_at: new Date().toISOString(), ...body };
      db[table].push(row);
      return { data: row };
    }
    if (op === 'upsert') {
      db[table] = [...db[table].filter((r) => r.user_id !== user), { ...NO_PROFILE_ROW, ...rows[0], ...body }];
      return {};
    }
    if (op === 'update') rows.forEach((r) => Object.assign(r, body));
    if (op === 'delete') db[table] = db[table].filter((r) => !rows.includes(r));
    let data: Row[] = rows.map((r) => ({ ...r }));
    if (table === 'vdot_history') {
      if (op === 'select') readVersion = version;
      data = data.sort((a, b) => b.applied_at.localeCompare(a.applied_at) || b.id - a.id).map((h) => ({ ...h, results: db.results.find((r) => r.id === h.result_id) ?? null }));
    }
    if (table === 'planned_sessions') data = data.map((s) => ({ ...s, plans: { today: must(db.plans.find((p) => p.id === s.plan_id)).input.today } }));
    if (table === 'results') data = data.sort((a, b) => b.id - a.id).map((r) => ({ ...r, vdot_history: db.vdot_history.filter((h) => h.result_id === r.id) }));
    return { data: single ? (data[0] ?? null) : data };
  };
  const q: Row = { then: (ok: () => void, no: () => void) => request(`${table}.${op}`, run).then(ok, no) };
  for (const m of ['select', 'order', 'limit', 'gte', 'range']) q[m] = () => q; // `gte`, `range`: no runs in these walks
  for (const m of ['insert', 'upsert', 'update']) q[m] = (row: Row) => ((op = m), (body = row), q);
  q.delete = () => ((op = 'delete'), q);
  q.eq = (key: string, v: unknown) => (where.push((r) => r[key] === v), q);
  q.match = (m: Row) => (where.push((r) => Object.entries(m).every(([k, v]) => r[k] === v)), q);
  q.single = q.maybeSingle = () => ((single = true), q);
  return q;
};

const storePlan = (a: Row, day = new Date().toISOString()) => {
  db.plans.forEach((p) => p.user_id === user && (p.status = 'archived'));
  const id = nextId++;
  db.plans.push({ id, user_id: user, status: 'active', created: day, input: a.p_input, weeks: a.p_weeks, peak_km: a.p_peak_km, max_long_run_km: a.p_max_long_run_km });
  a.p_sessions.forEach((s: Row) => db.planned_sessions.push({ ...s, id: nextId++, user_id: user, plan_id: id }));
  return id;
};
const rpc = (_: string, a: Row) => ({
  then: (ok: () => void, no: () => void) =>
    request('create_plan', () => {
      if (user === null || a.p_disclaimer_accepted !== true) return { error: { code: '22023' }, status: 400 };
      version++;
      return { data: storePlan(JSON.parse(JSON.stringify(a))) };
    }).then(ok, no),
});

const OLD_INPUT: PlanInput = {
  goal: 'HM', today: addDays(START, -30), raceDate: addDays(START, 96), goalTimeS: 6600, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 50,
  longestRunKm: 18, vdot: 44, consistentWeeks: '6+',
};
/** Accounts by name: `new…` is empty, `vdot…` has a VDOT and a profile, `plan…` has a plan too. */
const ACCOUNTS = ['newA', 'newB', 'vdotA', 'planA'] as const;
type Account = (typeof ACCOUNTS)[number];
function seedDatabase() {
  db = { results: [], vdot_history: [], plans: [], planned_sessions: [], profiles: [], run_logs: [] };
  nextId = 1;
  for (const name of ['vdotA', 'planA'] as const) {
    user = name;
    const id = nextId++;
    db.results.push({ id, user_id: user, distance_m: 10000, duration_s: 2760, result_date: addDays(START, -62), bad_conditions: false, source: 'pace' });
    db.vdot_history.push({ id: nextId++, user_id: user, vdot: 44, applied_at: `${addDays(START, -60)}T03:00:00.000Z`, result_id: id });
    db.profiles.push({ user_id: user, display_name: `${name}-0`, birth_year: 1988, sex: 'male', weight_kg: 70, height_cm: 172 });
    if (name === 'planA') storePlan(JSON.parse(JSON.stringify({ p_input: OLD_INPUT, ...toPlanRows(generatePlan(OLD_INPUT)) })));
  }
  user = null;
  fault = null;
  version = readVersion = 0;
  requests = [];
}

// ---------------------------------------------------------------- the screen

type El = { type: string; props: Row; children: (El | string)[] };
const kids = (n: El): El[] => n.children.filter((c): c is El => typeof c !== 'string');
const all = (n: El): El[] => [n, ...kids(n).flatMap(all)];
const texts = (n: El): string[] => n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));
/** The screen the runner sees: the top of the stack, or its selected tab. */
const top = (): El => {
  const root = screen.container as unknown as El;
  const page = all(root).filter((n) => n.type === 'RNSScreen' && n.props['aria-hidden'] !== true).at(-1) ?? root;
  return all(page).find((n) => n.type === 'RNSTabsScreenIOS' && n.props.pointerEvents !== 'none') ?? page;
};
const seen = () => texts(top());
const path = () => (screen as unknown as { getPathname(): string }).getPathname();
const nameOf = (n: El) => n.props.accessibilityLabel ?? texts(n).join(' ');
const byRole = (role: string, name?: string) => all(top()).filter((n) => n.props.accessibilityRole === role && (name === undefined || nameOf(n) === name));
const enabled = (n: El | undefined): n is El => !!n && !n.props.accessibilityState?.disabled;
const button = (name: string) => byRole('button', name)[0] as El | undefined;
const group = (label: string) => all(top()).find((n) => n.props.accessibilityRole === 'radiogroup' && n.props.accessibilityLabel === label);
const radios = (label: string) => all(group(label) ?? { type: '', props: {}, children: [] }).filter((n) => n.props.accessibilityRole === 'radio');
const checked = (label: string) => radios(label).findIndex((r) => r.props.accessibilityState.checked);
const field = (label: string) => all(top()).find((n) => n.type === 'TextInput' && `${n.props.accessibilityLabel}, `.startsWith(`${label}, `)); // an error follows the label
const picker = () => all(top()).find((n) => typeof n.props.testID === 'string' && n.props.selection !== undefined);

const settle = (ms = 20) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const press = async (el: El | undefined): Promise<boolean> => {
  if (!enabled(el)) return false;
  await fireEvent.press(el as never);
  return true;
};
const type = async (label: string, text: string) => {
  const el = field(label);
  if (!el) return false;
  await fireEvent.changeText(el as never, text);
  return true;
};
const choose = async (label: string, i: number) => {
  const el = radios(label)[i];
  if (!el) return false;
  await fireEvent.press(el as never);
  return true;
};
const pickDate = async (day: string) => {
  const el = picker();
  if (!el) return false;
  await fireEvent(el as never, 'dateChange', { nativeEvent: { date: fromIsoDate(day).toISOString() } });
  return true;
};

const L = {
  time: t('form.duration'), distance: t('form.distance'), goal: t('createPlan.goal'), goalTime: t('createPlan.goalTime'), next: t('createPlan.next'),
  km: t('profile.km'), unit: t('profile.longest'), runs: t('profile.runs'), day: t('profile.longRunDay'), fast: t('profile.fastWorkouts'),
  consistent: t('profile.consistent'), sex: t('profile.sex'), plans: t('planChoice.title'), create: t('today.createPlan'), calculate: t('pace.calculate'),
};
const longestLabel = () => (field(t('profile.longestKm')) ? t('profile.longestKm') : t('profile.longestMin'));
const PERSONAL = { name: t('profile.name'), birthYear: t('profile.birthYear'), weightKg: t('profile.weight'), heightCm: t('profile.height') } as const;
const RACE_CHIPS = ['5K', '10K', 'HM', 'FM'] as const;
const CONSISTENT = ['<4', '4-5', '6+'] as const;
const FM_IDS: FmPlanId[] = ['basic', '2Q', 'cycle4', 'cycle5', 'final18', 'final18Time', 'final12'];
const today = () => toIsoDate(new Date());

type GoalForm = { goal: 'HM' | 'FM'; raceDate: string; time: string };
type Personal = { name: string; birthYear: string; weightKg: string; heightCm: string; sex: number };
type Answers = { km: string; unit: 'km' | 'min'; longest: string; runs: number; day: number; fast: number; consistent: number };
const readGoalForm = (): GoalForm => ({
  goal: checked(L.goal) === 1 ? 'FM' : 'HM', raceDate: toIsoDate(new Date(must(picker()).props.selection)), time: must(field(L.goalTime)).props.value,
});
const readPersonalForm = (): Personal => ({
  name: must(field(PERSONAL.name)).props.value, birthYear: must(field(PERSONAL.birthYear)).props.value, weightKg: must(field(PERSONAL.weightKg)).props.value,
  heightCm: must(field(PERSONAL.heightCm)).props.value, sex: checked(L.sex),
});
const readAnswers = (): Answers => ({
  km: must(field(L.km)).props.value, unit: checked(L.unit) === 0 ? 'km' : 'min', longest: must(field(longestLabel())).props.value, runs: checked(L.runs) + 3,
  day: checked(L.day), fast: checked(L.fast), consistent: checked(L.consistent),
});
const num = (s: string) => (s === '' ? null : Number(s.replace(',', '.')));
const toProfile = (p: Personal): Profile => ({
  displayName: p.name || null, birthYear: num(p.birthYear), sex: p.sex === 0 ? 'male' : p.sex === 1 ? 'female' : null, weightKg: num(p.weightKg), heightCm: num(p.heightCm),
});
const rowToPersonal = (r: Row | undefined): Personal => {
  const s = (v: unknown) => (v == null ? '' : String(v).replace('.', ','));
  return { name: r?.display_name ?? '', birthYear: s(r?.birth_year), weightKg: s(r?.weight_kg), heightCm: s(r?.height_cm), sex: r?.sex === 'male' ? 0 : r?.sex === 'female' ? 1 : 2 };
};
const rowToProfile = (r: Row | undefined): Profile | null =>
  r ? { displayName: r.display_name, birthYear: r.birth_year, sex: r.sex, weightKg: r.weight_kg, heightCm: r.height_cm } : null;

/** The texts of the review, built from an input alone. */
const reviewOf = (input: PlanInput): string[] => {
  const plan = generatePlan(input);
  const v = planVolume(plan);
  const g = goalCheck(input, trainingWeekCount(plan));
  const m = checkMinimums(input, plan);
  return [
    ...(input.goal === 'FM' ? [t(`planChoice.plans.${input.fmPlan}.name`)] : []),
    t('planReview.summary', { ...v, longKm: formatKm(Math.round(v.longestKm * 10) * 100) }),
    t(`planReview.goal.${g.label}`, { time: formatDuration(Math.round(g.suggestedTimeS ?? 0)) }),
    ...[...(m.fmOverPredicts ? ['fmOverPredicts'] : []), ...m.warn, ...(plan.warnings ?? [])].map((w) => t(`planReview.warning.${w}`)),
  ];
};
const readReview = () => seen().slice(1, seen().indexOf(t('planReview.disclaimer')));

// ---------------------------------------------------------------- the model and its rules

const RULES = {
  first: 'the first VDOT comes from the result the runner entered last',
  input: 'the stored input is the last confirmed answers and the VDOT in force',
  plan: 'the stored plan is the one of its input, and the review showed it',
  profile: 'the stored profile is what the profile step showed',
  forms: 'a form shows what was typed last, else what is stored',
  once: 'nothing is stored twice, and nothing the runner corrected before it was confirmed',
  accepted: 'nothing is stored without the disclaimer or by a step that only moves on',
  fresh: 'back on the tabs, the app has read what is stored',
  screens: 'the tabs show what is stored, and nothing of another account',
  moving: 'no screen is empty, loads for ever, or has no way on',
} as const;
type Rule = keyof typeof RULES;
class Broken extends Error {
  constructor(public rule: Rule, public known: string | null, detail: string) {
    super(detail);
  }
}
const same = (a: unknown, b: unknown) => {
  try {
    expect(a).toEqual(b);
    return true;
  } catch {
    return false;
  }
};
const check = (rule: Rule, ok: boolean, detail: () => string, known: string | null = null) => {
  if (ok) return;
  if (known === null || !AVOID.includes(known)) throw new Broken(rule, known, detail());
  m.hits.add(known);
  m.passed.push(`${known} ${rule}: ${detail()}`);
};
const show = (x: unknown) => JSON.stringify(x);

type Model = {
  /** The result the Pace calculator gave last; null once it is typed over. */
  entered: RaceResult | null;
  typedGoal: GoalForm | null;
  typedAnswers: Answers | null;
  typedPersonal: Partial<Personal>;
  /** Set by "Tiếp tục". */
  goal: GoalForm | null;
  answers: Answers | null;
  personal: Personal | null;
  fmPlan: FmPlanId | null;
  /** A plan picked for exactly these answers. */
  picked: { key: string; id: FmPlanId } | null;
  /** The input of a save whose answer was lost. */
  lostInput: PlanInput | null;
  /** What the app knew before a VDOT update without an answer: it works from that until it reads again. */
  saw: { vdot: number; entries: number } | null;
  /** First results of failed saves. */
  refused: string[];
  arrived: string;
  /** The day the choice of FM plans was opened: its suggestions are of that day. */
  choiceDay: string;
  /** "Thông tin cá nhân" was stored, but the app heard nothing. */
  infoLost: boolean;
  /** The runner left without a network, so the tabs may show what they had, until the next load that works. */
  blind: boolean;
  /** A race that came too close put a second goal step on top of the first forms. */
  restarted: boolean;
  hits: Set<string>;
  /** Known defects met and passed by (WALK_AVOID). */
  passed: string[];
  saves: number;
};
let m: Model;
const DEFAULT_ANSWERS: Answers = { km: '', unit: 'km', longest: '', runs: 4, day: 6, fast: -1, consistent: -1 };
const forgetForms = () => Object.assign(m, { typedGoal: null, typedAnswers: null, typedPersonal: {}, goal: null, answers: null, personal: null, fmPlan: null, picked: null, infoLost: false });
const resultKey = (r: Row) => `${r.distance_m}/${r.duration_s}/${r.result_date}`;
const enteredKey = (r: RaceResult) => `${r.distanceM}/${r.durationS}/${r.date}`;

const expectedInput = (vdot: number): PlanInput => {
  const g = must(m.goal);
  const a = must(m.answers);
  const longest = must(num(a.longest));
  return {
    ...completeLongestRun({
      goal: g.goal, today: today(), raceDate: g.raceDate, goalTimeS: must(parseDuration(g.time)), runsPerWeek: a.runs as PlanInput['runsPerWeek'], longRunDay: a.day as PlanInput['longRunDay'],
      currentKmPerWeek: must(num(a.km)), vdot, consistentWeeks: CONSISTENT[a.consistent],
      ...(g.goal === 'FM' ? { fastWorkouts6w: a.fast === 0 } : {}),
      ...(a.unit === 'km' ? { longestRunKm: longest } : { longestRunMin: longest }),
    }),
    ...(g.goal === 'FM' ? { fmPlan: must(m.fmPlan) } : {}),
  };
};
const answersKey = (day = today()) => show([m.goal, m.answers, newestVdot()?.vdot ?? m.entered, day]);
const TABS = ['/today', '/plan', '/pace', '/profile'];

/** What must hold on every screen, checked once it is at rest. */
function checkScreen() {
  const now = path();
  const words = seen();
  const allWords = texts(screen.container as unknown as El);
  const typedIn = all(screen.container as unknown as El).filter((n) => n.type === 'TextInput').map((n) => String(n.props.value));
  const arrived = now !== m.arrived;
  if (arrived && now === '/create-plan' && ['/create-plan/generating', '/create-plan/review', '/create-plan/plans'].includes(m.arrived) && !enabled(button(L.next))) m.restarted = true;
  if (now === '/' || TABS.includes(now)) m.restarted = false;
  const twice = m.restarted ? 'stack' : null;
  m.arrived = now;
  const failed = words.includes(t('status.error'));
  if (readVersion === version) m.blind = false;
  if (failed) m.hits.add('A29');

  check('moving', words.length > 0, () => `${now} is empty`);
  check('moving', !words.includes(t('status.loading')), () => `${now} still loads`);
  check('moving', now === '/' || TABS.includes(now) || router.canGoBack(), () => `${now} has no way back`);
  for (const other of ACCOUNTS.filter((a) => a !== user))
    check('screens', ![...allWords, ...typedIn].some((w) => w.includes(`${other}-`)), () => `${user ?? 'signed out'} sees a name of ${other}`);
  if (user === null) return;

  if (TABS.includes(now) && !failed) {
    check('fresh', readVersion === version || m.blind, () => `on ${now} after a save with a lost answer; stored: ${mine('plans').length} plan(s), VDOT ${newestVdot()?.vdot ?? 'none'}; seen: ${words.slice(0, 6).join(' | ')}`, 'A28');
    const p = activePlan();
    if (readVersion !== version) return; // offline or passed by: these screens cannot be right
    if (now === '/plan') {
      const expected = p ? Object.values(planSummary({ input: p.input, plan: storedPlan(p) }, i18n.t)) : [t('today.noPlan')];
      check('screens', expected.every((x) => words.includes(x)), () => `Plan shows ${words.slice(0, 5).join(' | ')}, stored ${expected.join(' | ')}`);
    }
    if (now === '/pace' && newestVdot()) check('screens', words.includes(formatOneDecimal(must(newestVdot()).vdot)), () => `Pace shows ${words.slice(0, 4).join(' | ')}, stored ${must(newestVdot()).vdot}`);
    if (now === '/profile') {
      const name = storedProfile()?.display_name;
      if (name) check('screens', words.some((w) => w.includes(name)), () => `Profile shows ${words.slice(0, 4).join(' | ')}, stored ${name}`);
    }
  }
  if (!arrived || failed) return;
  if (now === '/create-plan' && picker()) {
    const expected = m.typedGoal ?? { goal: 'HM', raceDate: addDays(today(), 126), time: '' };
    check('forms', same(readGoalForm(), expected), () => `goal step shows ${show(readGoalForm())}, expected ${show(expected)}`, twice);
  }
  if (now === '/create-plan/profile') {
    const fm = m.goal?.goal === 'FM';
    const a = m.typedAnswers ?? DEFAULT_ANSWERS;
    const expected = { ...a, runs: Math.min(a.runs, fm ? 6 : 7), fast: fm ? a.fast : -1 };
    check('forms', same(readAnswers(), expected), () => `profile step shows ${show(readAnswers())}, expected ${show(expected)}`, twice);
    const personal = { ...rowToPersonal(storedProfile()), ...m.typedPersonal };
    check('forms', same(readPersonalForm(), personal), () => `profile step shows ${show(readPersonalForm())}, expected ${show(personal)}`, twice ?? (m.infoLost ? 'info' : null));
    m.typedPersonal = readPersonalForm();
  }
  if (now === '/personal-info') check('forms', same(readPersonalForm(), rowToPersonal(storedProfile())), () => `personal data shows ${show(readPersonalForm())}, stored ${show(storedProfile())}`);
  if (now === '/create-plan/plans' && m.picked?.key === answersKey())
    check('forms', shownFmPlan() === m.picked.id, () => `the choice shows ${shownFmPlan()}, picked was ${m.picked?.id}`);
}
const storedPlan = (p: Row): Plan => fromPlanRows(p as never, db.planned_sessions.filter((s) => s.plan_id === p.id) as never);
const shownFmPlan = (): FmPlanId | undefined => {
  const words = texts(radios(L.plans)[checked(L.plans)]);
  return FM_IDS.find((id) => words.includes(t(`planChoice.plans.${id}.name`)));
};

/** No result, VDOT or plan twice; `tried` was refused on screen and then corrected, so it must not stay. */
function checkOnce() {
  const results = mine('results').map(resultKey);
  check('once', new Set(results).size === results.length, () => `results stored twice: ${show(results)}`);
  const entries = mine('vdot_history').map((h) => h.result_id);
  check('once', new Set(entries).size === entries.length, () => `VDOT entries stored twice: ${show(mine('vdot_history'))}`);
}

// ---------------------------------------------------------------- what the runner can do; false: not possible here

type Action = [name: string, ...args: (string | number | null)[]];
const asFault = (n: unknown, kind: unknown): Fault => (kind ? [n as number, kind as FaultKind] : null);

const act1: Record<string, (...args: any[]) => Promise<boolean>> = { // eslint-disable-line @typescript-eslint/no-explicit-any -- arguments come from the action lists
  /** Calculator or new-result form: a race `ago` days ago, then "Tính". */
  async result(race: number, time: string, ago: number) {
    const onPace = path() === '/' || path() === '/pace';
    if (!field(L.time)) return false;
    await choose(L.distance, race);
    await type(L.time, '');
    await type(L.time, time);
    await pickDate(addDays(today(), -ago));
    if (onPace) m.entered = null;
    if (!(await press(button(L.calculate)))) return false;
    if (onPace) m.entered = { distanceM: RACE_DISTANCE_M[RACE_CHIPS[race]], durationS: must(parseDuration(time)), date: addDays(today(), -ago) };
    return true;
  },
  /** Empties the time of the calculator, so its result goes. */
  async wipe() {
    if (!['/', '/pace'].includes(path()) || !field(L.time)) return false;
    await type(L.time, '');
    m.entered = null;
    return true;
  },
  tab: async (name: string) => {
    if (user === null || !TABS.includes(path())) return false;
    await act(async () => router.navigate(`/${name}` as never));
    return true;
  },
  /** "Tạo giáo án" of the calculator, Today, Plan or Profile. */
  async create() {
    if (path() === '/profile') return press(button(t('profileTab.newPlan')));
    return press(button(L.create));
  },
  async signIn(name: Account, n?: number, kind?: string) {
    if (path() !== '/sign-in') return false;
    jest.mocked(signInWithGoogle).mockImplementationOnce(async () => {
      user = name;
      emit('SIGNED_IN', { access_token: name, user: { id: name } } as Session);
      return { ok: true };
    });
    fault = asFault(n, kind);
    return press(button(t('signIn.google')));
  },
  later: () => press(button(t('signIn.later'))),
  async signOut() {
    if (path() !== '/profile') return false;
    await press(button(t('profileTab.signOut')));
    forgetForms();
    Object.assign(m, { entered: null, lostInput: null, saw: null });
    if (!seen().some((w) => /đăng nhập/i.test(w))) m.hits.add('A36');
    return true;
  },
  back: async () => {
    const page = all(screen.container as unknown as El).filter((n) => n.type === 'RNSScreen' && n.props['aria-hidden'] !== true).at(-1);
    if (TABS.includes(path()) || !router.canGoBack() || page?.props.gestureEnabled === false) return false;
    await act(async () => router.back());
    return true;
  },
  /** Back until a tab. */
  leave: async (n?: number, kind?: string) => {
    fault = asFault(n, kind);
    if (kind) m.blind = true;
    for (let i = 0; i < 9 && !TABS.includes(path()); i++) if (!(await act1.back())) return false;
    return true;
  },
  /** To another app for longer than RELOAD_AFTER_MS, and back: the app loads again. */
  away: async () => {
    const emitState = (state: string) => jest.mocked(AppState.addEventListener).mock.calls.forEach(([event, cb]) => event === 'change' && (cb as (s: string) => void)(state));
    await act(async () => emitState('background'));
    jest.setSystemTime(Date.now() + 6 * 60_000);
    await act(async () => emitState('active'));
    return true;
  },
  async retry() {
    m.arrived = '';
    return press(button(t('status.retry')));
  },
  toPace: () => press(button(t('createPlan.toPace'))),
  /** The app stays open for `days`; it comes to the front again. */
  day: async (days: number) => {
    jest.setSystemTime(Date.now() + days * 86_400_000);
    await act(async () => jest.mocked(AppState.addEventListener).mock.calls.forEach(([event, cb]) => event === 'change' && (cb as (s: string) => void)('active')));
    return true;
  },

  // Goal step
  goal: async (i: number) => (await choose(L.goal, i)) && typedGoal(),
  race: async (days: number) => path() === '/create-plan' && (await pickDate(addDays(today(), days))) && typedGoal(),
  time: async (text: string) => (await type(L.goalTime, '')) && (await type(L.goalTime, text)) && typedGoal(),
  // Profile step
  km: async (text: string) => (await type(L.km, text)) && typedAnswers(),
  unit: async (i: number) => (await choose(L.unit, i)) && typedAnswers(),
  longest: async (text: string) => (await type(longestLabel(), text)) && typedAnswers(),
  runs: async (n: number) => (await choose(L.runs, n - 3)) && typedAnswers(),
  longDay: async (i: number) => (await choose(L.day, i)) && typedAnswers(),
  fast: async (i: number) => (await choose(L.fast, i)) && typedAnswers(),
  consistent: async (i: number) => (await choose(L.consistent, i)) && typedAnswers(),
  /** A personal field, here or in "Thông tin cá nhân". */
  personal: async (key: keyof typeof PERSONAL | 'sex', value: string | number) => {
    const text = key === 'name' && value ? `${user}-${value}` : value;
    if (!(key === 'sex' ? await choose(L.sex, value as number) : await type(PERSONAL[key], text as string))) return false;
    if (path() === '/create-plan/profile') m.typedPersonal = { ...m.typedPersonal, [key]: text };
    return true;
  },
  // Plan choice
  fm: async (i: number) => {
    if (!(await choose(L.plans, i))) return false;
    m.picked = { key: answersKey(m.choiceDay), id: must(shownFmPlan()) };
    return true;
  },

  /** "Tiếp tục" of the three forms. */
  async next() {
    const now = path();
    if (!enabled(button(L.next))) return false;
    if (now === '/create-plan') m.goal = m.typedGoal = readGoalForm();
    if (now === '/create-plan/profile') Object.assign(m, { answers: readAnswers(), personal: readPersonalForm(), choiceDay: today() });
    if (now === '/create-plan/plans') m.fmPlan = must(shownFmPlan());
    await press(button(L.next));
    const late = m.typedGoal !== null && addDays(today(), 84) > m.typedGoal.raceDate;
    const told = late && seen().includes(t('errors.raceTooSoon', { weeks: 12 })); // B20: the runner stays and reads why
    check('moving', path() !== now || told, () => `"${L.next}" is enabled and does nothing on ${now}, race on ${m.typedGoal?.raceDate}, today ${today()}: ${seen().join(' | ')}`, late ? 'late' : m.restarted ? 'stack' : null);
    return true;
  },
  async generated() {
    if (path() !== '/create-plan/generating') return false;
    await settle(5200);
    check('moving', path() !== '/create-plan/generating', () => 'generating never ends');
    return true;
  },
  tick: async () => path() === '/create-plan/review' && press(byRole('checkbox')[0]),
  edit: () => press(button(t('planReview.edit'))),
  save: (n?: number, kind?: string, taps = 1) => save(asFault(n, kind), taps),

  // VDOT and personal data
  open: (what: 'new' | 'edit' | 'info') =>
    path() === { new: '/pace', edit: '/pace', info: '/profile' }[what]
      ? press(what === 'info' ? all(top()).filter((n) => n.props.accessibilityRole === 'button')[0] : button(t(what === 'new' ? 'pace.newResult' : 'newResult.editTitle')))
      : Promise.resolve(false),
  bad: async () => path() === '/new-result' && press(byRole('checkbox')[0]),
  apply: (n?: number, kind?: string) => apply(asFault(n, kind)),
  saveInfo: (n?: number, kind?: string) => saveInfo(asFault(n, kind)),
};
const typedGoal = () => {
  m.typedGoal = readGoalForm();
  return true;
};
const typedAnswers = () => {
  const a = readAnswers();
  // Not shown for a half marathon, and kept for when the goal changes back.
  m.typedAnswers = { ...a, fast: radios(L.fast).length ? a.fast : (m.typedAnswers?.fast ?? -1) };
  return true;
};

async function save(f: Fault, taps: number): Promise<boolean> {
  if (path() !== '/create-plan/review') return false;
  const el = button(t('planReview.create'));
  const ticked = byRole('checkbox')[0].props.accessibilityState.checked as boolean;
  const plans = mine('plans').length;
  const hadPlan = !!activePlan();
  const newest = newestVdot();
  const review = readReview();
  const before = version;
  const wasFresh = readVersion === version;
  fault = f;
  if (!ticked) {
    await fireEvent.press(el as never);
    await settle();
    check('accepted', version === before, () => `stored without the disclaimer: ${requests.join(', ')}`);
    return true;
  }
  if (!enabled(el)) return false;
  // In one go: a second tap before the next render finds the button still enabled.
  await act(async () => { for (let i = 0; i < taps; i++) el.props.onClick({ stopPropagation() {} }); });
  await settle(60);
  const stored = mine('plans').slice(plans);
  const redirected = ['/create-plan/generating', '/create-plan'].includes(path());
  check('accepted', !redirected || version === before, () => `stored by a tap that only went to ${path()}`);
  if (redirected) return true;

  // The VDOT of a first try without an answer goes when the runner has corrected its result since: the app never showed it.
  const inForce = newest && mine('vdot_history').some((h) => h.id === newest.id) ? newest : undefined;
  const vdot = inForce?.vdot ?? (m.entered && shownVdot(m.entered.distanceM, m.entered.durationS));
  if (stored.length) {
    m.saves++;
    check('once', stored.length === 1, () => `${stored.length} plans stored by one save`);
    const input = stored[0].input as PlanInput;
    if (inForce && m.entered && enteredKey(m.entered) !== resultKey(must(db.results.find((r) => r.id === inForce.result_id)))) m.hits.add('A35');
    if (!inForce) {
      const used = db.results.find((r) => r.id === newestVdot()?.result_id);
      check('first', !!used && !!m.entered && resultKey(used) === enteredKey(m.entered), () => `entered last: ${m.entered ? enteredKey(m.entered) : 'nothing, the result was cleared'}; stored: ${used && resultKey(used)} VDOT ${newestVdot()?.vdot}`, 'A1');
    }
    const expected = expectedInput(must(vdot));
    const known = m.hits.has('A1') ? 'A1' : wasFresh ? null : 'A28';
    check('input', same(input, expected), () => `stored ${show(input)}, expected ${show(expected)}`, known);
    check('input', newestVdot()?.vdot === input.vdot, () => `the plan has VDOT ${input.vdot}, in force is ${newestVdot()?.vdot}`, known);
    const { p_weeks, p_sessions } = JSON.parse(show(toPlanRows(generatePlan(input))));
    const sessions = db.planned_sessions.filter((s) => s.plan_id === stored[0].id).map(({ week_index, session_date, kind, steps }) => ({ week_index, session_date, kind, steps }));
    check('plan', same(stored[0].weeks, p_weeks) && same(sessions, p_sessions), () => `not the plan of ${show(input)}`);
    check('plan', same(review, reviewOf(input)), () => `the review showed ${show(review)}, stored is ${show(reviewOf(input))}`);
    const profile = toProfile(must(m.personal));
    const empty = Object.values(profile).every((v) => v === null);
    check('profile', same(rowToProfile(storedProfile()), profile) || (empty && !storedProfile()), () => `stored ${show(storedProfile())}, shown ${show(profile)}`);
    check('once', !m.lostInput || !same(m.lostInput, input), () => 'the retry after a lost answer stored the same plan again', 'A28');
    if (hadPlan && !m.hits.has('asked')) m.hits.add('A34');
  }
  checkOnce();
  if (!inForce && m.entered) m.refused.push(enteredKey(m.entered));
  if (path() === '/today') {
    const kept = mine('results').map(resultKey).filter((k) => m.refused.includes(k) && m.entered && k !== enteredKey(m.entered));
    check('once', !kept.length, () => `the save of ${kept[0]} was reported as failed and the runner corrected it to ${enteredKey(must(m.entered))}; stored VDOTs: ${show(mine('vdot_history').map((h) => h.vdot))}`, 'first');
    m.refused = [];
    // The retry after a lost answer finds the plan that the first try stored, and stores no second one.
    const found = !stored.length && !!m.lostInput && same(m.lostInput, activePlan()?.input) && same(m.lostInput, expectedInput(must(vdot)));
    check('moving', stored.length === 1 || found, () => 'Today opened, but no plan is stored');
    forgetForms();
    Object.assign(m, { entered: null, lostInput: null, saw: null });
  } else {
    check('moving', path() === '/create-plan/review' && [t('errors.saveNetwork'), t('errors.saveFailed')].some((e) => seen().includes(e)) && enabled(button(t('planReview.create'))),
      () => `after a failed save ${path()} shows ${seen().join(' | ')}`);
    if (stored.length) m.lostInput = stored[0].input as PlanInput;
  }
  return true;
}

async function apply(f: Fault): Promise<boolean> {
  if (path() !== '/new-result') return false;
  const el = button(t('newResult.update')) ?? button(t('newResult.saveEdit'));
  if (!enabled(el)) return false;
  const words = seen();
  // A correction that keeps the VDOT names it once.
  const change = words.map((w) => /^VDOT (\S+) → (\S+)$/.exec(w) ?? /^VDOT không đổi: ((\S+))$/.exec(w)).find(Boolean);
  const saw = (readVersion === version ? null : m.saw) ?? { vdot: must(newestVdot()).vdot, entries: mine('vdot_history').length };
  const correcting = !button(t('newResult.update'));
  fault = f;
  await press(el);
  await settle(40);
  checkOnce();
  if (path() !== '/new-result') {
    m.saw = null;
    check('once', formatOneDecimal(saw.vdot) === change?.[1], () => `the proposal started from ${change?.[1]}, in force was ${saw.vdot}`, 'A67');
    check('input', formatOneDecimal(must(newestVdot()).vdot) === change?.[2], () => `the proposal said ${change?.[0]}, stored is ${must(newestVdot()).vdot}`);
    check('once', mine('vdot_history').length - saw.entries <= (correcting ? 0 : 1), () => `${mine('vdot_history').length - saw.entries} new entries`);
    return true;
  }
  m.saw = saw;
  check('moving', enabled(button(t('newResult.update')) ?? button(t('newResult.saveEdit'))), () => `after a failed save: ${seen().join(' | ')}`);
  return true;
}

async function saveInfo(f: Fault): Promise<boolean> {
  if (path() !== '/personal-info' || !enabled(button(t('personalInfo.save')))) return false;
  const shown = toProfile(readPersonalForm());
  const before = version;
  fault = f;
  await press(button(t('personalInfo.save')));
  await settle(40);
  // Newer than anything typed in create-plan, stored or not (B18); the goal and the training answers stay (D8).
  m.typedPersonal = {};
  if (version !== before) {
    check('profile', same(rowToProfile(storedProfile()), shown), () => `stored ${show(storedProfile())}, shown ${show(shown)}`);
    m.infoLost = path() === '/personal-info'; // stored, but the app did not hear it
  }
  return true;
}

// ---------------------------------------------------------------- walks

let emit: (e: AuthChangeEvent, s: Session | null) => void = () => {};
onSessionForgotten(() => { user = null; });
async function begin(account: Account | null) {
  await cleanup();
  jest.clearAllMocks(); // the calls of mocked components keep every old tree in memory
  jest.useFakeTimers();
  jest.setSystemTime(new Date(`${START}T09:00:00+07:00`));
  jest.mocked(AppState.addEventListener).mockClear();
  localStorage.clear();
  setPendingResult(null);
  clearPlanDraft();
  seedDatabase();
  user = account;
  m = { entered: null, typedGoal: null, typedAnswers: null, typedPersonal: {}, goal: null, answers: null, personal: null, fmPlan: null, picked: null, lostInput: null, saw: null, refused: [], arrived: '', choiceDay: '', infoLost: false, blind: false, restarted: false, hits: new Set(), passed: [], saves: 0 };
  jest.mocked(storedSession).mockImplementation(() => (user === null ? null : ({ user: { id: user } } as never))); // the draft is kept on the phone too
  jest.mocked(supabase.from).mockImplementation(from as never);
  jest.mocked(supabase.rpc).mockImplementation(rpc as never);
  jest.mocked(supabase.auth).onAuthStateChange.mockImplementation((cb) => {
    emit = cb as typeof emit;
    emit('INITIAL_SESSION', account && ({ access_token: account, user: { id: account } } as Session));
    return { data: { subscription: { unsubscribe: jest.fn() } } } as never;
  });
  jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => {
    m.hits.add('asked'); // the runner was told that the active plan is archived
    buttons?.at(-1)?.onPress?.();
  });
  await renderRouter('./src/app', { initialUrl: account ? '/today' : '/' });
  await settle();
}
/** One action, then the checks of the screen it leads to. */
const TYPING = ['goal', 'race', 'time', 'km', 'unit', 'longest', 'runs', 'longDay', 'fast', 'consistent', 'personal', 'fm'];
async function step([name, ...args]: Action): Promise<boolean> {
  const done = await act1[name](...args);
  if (TYPING.includes(name)) return done; // the screen is checked by the next step that leaves it
  fault = null;
  await settle();
  if (done) checkScreen();
  return done;
}
type Outcome = { broken: Broken | null; trace: Action[]; hits: string[]; saves: number };
async function play(account: Account | null, choose: (i: number) => Action | null): Promise<Outcome> {
  await begin(account);
  const trace: Action[] = [];
  const end = (broken: Broken | null): Outcome => ({ broken, trace, hits: [...m.hits].filter((h) => h !== 'asked'), saves: m.saves });
  try {
    checkScreen();
    for (let i = 0, action = choose(0); action; action = choose(++i)) {
      trace.push(action);
      if (!(await step(action))) trace.pop();
    }
    return end(null);
  } catch (e) {
    if (e instanceof Broken) return end(e);
    throw new Error(`${show(trace)}: ${(e as Error).stack}`);
  }
}
const replay = (account: Account | null, actions: Action[]) => play(account, (i) => actions[i] ?? null);

/** mulberry32: the same walk for the same seed. */
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};

/** The next action of a random runner: mostly forward, sometimes back, away, another day or a dropped connection. */
function runner(seed: number, length: number) {
  const rnd = random(seed);
  const one = <T,>(...xs: T[]): T => xs[Math.floor(rnd() * xs.length)];
  const chance = (p: number) => rnd() < p;
  const queue: Action[] = [];
  const broken = (max: number): (number | string)[] => (chance(0.5) ? [1 + Math.floor(rnd() * max), one('before', 'after', 'after', 'server', 'offline', 'drop')] : []);
  const race = (): Action => one<Action>(['result', 1, one('40:00', '45:00', '50:00', '58:00'), one(0, 0, 3, 10)], ['result', 0, one('19:30', '22:00', '25:00', '28:00'), one(0, 1, 7)], ['result', 2, one('1:35:00', '1:50:00', '2:10:00'), one(0, 2, 20)]);
  const personal = (): Action => one<Action>(['personal', 'name', one('', '1', '2', '3')], ['personal', 'weightKg', one('', '58', '61,5', '75')], ['personal', 'birthYear', one('', '1990', '1979')], ['personal', 'heightCm', one('', '165', '180')], ['personal', 'sex', one(0, 1, 2)]);
  const goalTime = (fm: boolean) => (fm ? one('3:30:00', '4:00:00', '4:30:00') : one('1:35:00', '1:50:00', '2:05:00'));
  const anyDay = (): Action => ['day', one(1, 1, 1, 1, 3, 10, 45)];
  const answer = (): Action[] =>
    one<Action[]>(
      [['km', one('45', '52,5', '60', '80')]], [['runs', one(3, 4, 5, 5, 6, 7)]], [['longDay', one(0, 4, 5, 6)]], [['fast', one(0, 0, 1)]], [['consistent', one(0, 1, 2, 2)]],
      [['unit', 0], ['longest', one('12', '16', '18,5')]], [['unit', 1], ['longest', one('80', '95', '120')]], [personal()], [personal(), personal()],
    );
  // Leaves the flow, changes what the plan is made from, and comes back to the same draft.
  const detour = (): Action[] => [
    ['leave'],
    ...one<Action[]>(
      [['tab', 'pace'], ['open', 'edit'], race(), ['apply', ...broken(9)], ['back']], [['tab', 'pace'], ['open', 'edit'], race(), ['apply']], [['tab', 'pace'], ['open', 'new'], race(), ['apply'], ['back']],
      [['tab', 'profile'], ['open', 'info'], personal(), personal(), ['saveInfo', ...broken(2)], ['back']],
    ),
    ['tab', one('today', 'profile')], ['create'], ['next'], ['next'],
  ];
  const at: Record<string, () => Action[]> = {
    '/': () => (m.entered ? one<Action[]>([['create']], [['create']], [race()], [['wipe']], [anyDay()]) : [race()]),
    '/sign-in': () => one<Action[]>([['signIn', one(...ACCOUNTS), ...broken(6)]], [['signIn', 'newA']], [['signIn', one('newA', 'newB')]], [['later']]),
    '/today': () => one<Action[]>([['create']], [['create']], [['create']], [['create']], [['tab', 'pace']], [['tab', 'pace']], [['tab', 'plan']], [['tab', 'profile']], [['tab', 'profile']], [anyDay()]),
    '/plan': () => one<Action[]>([['create']], [['create']], [['create']], [['tab', 'today']], [['tab', 'pace']], [['tab', 'profile']]),
    '/pace': () => {
      // A result whose save lost its answer, left without a network: the app still shows the old VDOT, and the next one starts from it.
      if (newestVdot() && field(L.time) === undefined && chance(0.2)) return [['open', 'new'], race(), ['apply', one(1, 2, 3, 3), one('after', 'drop')], ['leave', 1, 'offline'], ['open', 'new'], race(), ['apply', ...broken(6)]];
      if (newestVdot() && field(L.time) === undefined) return one<Action[]>([['open', 'new'], race(), ['apply', ...broken(9)]], [['open', 'edit'], race(), ['apply', ...broken(7)]], [['open', one('new', 'edit')], race(), ['bad'], ['result', 1, one('41:00', '62:00'), 0], ['apply']], [['tab', 'today'], ['create']], [['tab', 'profile']]);
      if (AVOID.includes('A1') && m.entered) return [['create']];
      return m.entered ? one<Action[]>([['create']], [['create']], [race()], [['wipe']], [['tab', one('today', 'plan', 'profile')], ['create']]) : one<Action[]>([race(), ['create']], [race(), ['create']], [race()], [['tab', one('today', 'plan', 'profile')], ['create']]);
    },
    '/profile': () => Object.keys(m.typedPersonal).length && chance(0.4) ? [['open', 'info'], personal(), ['saveInfo', ...broken(1)], ['back'], ['create']] : one<Action[]>([['create']], [['create']], [['create']], [['open', 'info'], personal(), personal(), ['saveInfo', ...broken(4)]], [['open', 'info'], personal(), ['saveInfo']], [['tab', one('today', 'pace')]], [['signOut']], [['tab', 'plan']]),
    '/create-plan': () => {
      if (button(t('createPlan.toPace'))) return [['toPace']];
      if (!enabled(button(L.next)))
        return field(L.goalTime)?.props.value === '' || chance(0.5) ? [['goal', one(0, 1)], ['time', goalTime(checked(L.goal) === 1)]] : [['race', one(90, 126, 150, 180)], ['time', goalTime(checked(L.goal) === 1)]];
      return one<Action[]>([['next']], [['next']], [['next']], [['next']], [['next']], [['goal', 1], ['time', goalTime(true)], ['next']], [['goal', 0], ['time', goalTime(false)], ['next']], [['race', one(84, 90, 119, 150, 182)]], [['back']], [anyDay()]);
    },
    '/create-plan/profile': () => {
      if (!enabled(button(L.next))) {
        const a = readAnswers();
        const fill: Action[] = [];
        if (!num(a.km) || chance(0.5)) fill.push(['km', one('45', '52,5', '60', '80', '130')]);
        if (!num(a.longest) || chance(0.5)) fill.push(...one<Action[]>([['unit', 0], ['longest', one('12', '16', '22')]], [['unit', 1], ['longest', one('80', '95', '125')]]));
        if (a.consistent < 0) fill.push(['consistent', one(0, 1, 2, 2)]);
        if (a.fast < 0 && radios(L.fast).length) fill.push(['fast', one(0, 0, 1)]);
        if (chance(0.3)) fill.push(...answer());
        return fill.length ? fill : one<Action[]>([['back']], answer());
      }
      return one<Action[]>([['next']], [['next']], [['next']], [['next']], [['next']], [['next']], [...answer(), ['next']], [...answer(), ['back'], ['back']], [['back']], [['back'], ['back']], [anyDay()]);
    },
    '/create-plan/plans': () => chance(0.15) && newestVdot() ? detour() : one<Action[]>([['next']], [['next']], [['next']], [['fm', one(0, 1, 2, 3)], ['next']], [['fm', one(1, 2, 3)], ['next']], [['fm', one(1, 2)], ['back']], [['back']], [anyDay()]),
    '/create-plan/generating': () => one<Action[]>([['generated']], [['generated']], [['generated']], [['generated']], [['generated']], [['back']], [anyDay()]),
    '/create-plan/review': () => {
      if (chance(0.12) && newestVdot()) return detour();
      if (!byRole('checkbox')[0].props.accessibilityState.checked) return one<Action[]>(...Array<Action[]>(9).fill([['tick']]), [['save']], [['edit']], [['back']], [['back'], ['back'], ['back'], ['back']], [anyDay()]);
      return one<Action[]>([['save']], [['save']], [['save']], [['save', ...broken(10)]], [['save', ...broken(6)]], [['save', ...broken(6)]], [['save', null, null, 2]], [['edit']], [['back']], [anyDay()]);
    },
    '/new-result': () => one<Action[]>([['apply', ...broken(4)]], [race(), ['apply']], [['back']], [['back']]),
    '/personal-info': () => one<Action[]>([['saveInfo', ...broken(3)]], [personal(), ['saveInfo']], [['back']], [['back']]),
  };
  // Most walks start with a straight way to the review, so that what follows happens to a real draft.
  if (chance(0.7)) {
    const as = START_AS[seed % START_AS.length];
    if (as === null) queue.push(race(), ['create'], ['signIn', one(...ACCOUNTS)]);
    if (as === 'newA') queue.push(['tab', 'pace'], race());
    const fm = chance(0.4);
    queue.push(['create'], ['goal', fm ? 1 : 0], ['race', one(90, 126, 126, 150, 180)], ['time', goalTime(fm)], ['next'], ['km', one('45', '60', '80')], ['longest', one('12', '16', '18,5')], ['consistent', one(0, 1, 2)]);
    if (fm) queue.push(['fast', one(0, 1)]);
    if (chance(0.4)) queue.push(personal());
    queue.push(['next']);
    if (fm) queue.push(...one<Action[]>([['next']], [['fm', one(1, 2)], ['next']]));
    queue.push(['generated']);
    if (as !== 'newA' && chance(0.4)) queue.push(...detour()); // impossible steps are skipped, a new account has no VDOT yet
  }
  return (i: number): Action | null => {
    if (i >= length) return null;
    if (button(t('status.retry'))) return ['retry'];
    if (!queue.length && m.blind && TABS.includes(path())) return ['away'];
    if (!queue.length) queue.push(...at[path()]());
    let action = must(queue.shift());
    if (AVOID.includes('stack') && m.restarted && action[0] === 'back') action = ['leave'];
    return action;
  };
}
const START_AS = [null, null, null, 'newA', 'vdotA', 'planA'] as const;
// expo-router preloads the tabs before their navigator is there, and says so in development.
const { error: logError } = console;
beforeAll(() => void jest.spyOn(console, 'error').mockImplementation((...args) => void (String(args[0]).includes("'PRELOAD'") || logError(...args))));
const walk = (seed: number) => play(START_AS[seed % START_AS.length], runner(seed, Number(process.env.WALK_LENGTH ?? 36)));

/** The shortest list that still breaks the same rule: actions that no longer matter, or can no longer be done, go. */
async function shrink(account: Account | null, { broken, trace }: Outcome): Promise<Action[]> {
  let best = trace;
  for (let size = Math.ceil(best.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2))
    for (let i = 0; i < best.length; ) {
      const less = [...best.slice(0, i), ...best.slice(i + size)];
      const res = await replay(account, less);
      if (res.broken?.rule === broken?.rule && res.broken?.known === broken?.known) best = res.trace;
      else i += size;
    }
  return best;
}

describe(`${WALKS} walks from seed ${FIRST_SEED}`, () => {
  const found: { seed: number; rule: Rule; line: string }[] = [];
  const total = { saves: 0, actions: 0 };
  beforeAll(async () => {
    for (let seed = FIRST_SEED; seed < FIRST_SEED + WALKS; seed++) {
      const out = await walk(seed);
      total.saves += out.saves;
      total.actions += out.trace.length;
      const { broken } = out;
      let list = out.trace;
      if (broken && process.env.WALK_SHRINK) list = await shrink(START_AS[seed % START_AS.length], out);
      if (broken) found.push({ seed, rule: broken.rule, line: `seed ${seed}${broken.known ? ` (${broken.known})` : ''}: ${broken.message}` });
      if (process.env.WALK_LOG)
        appendFileSync(process.env.WALK_LOG, `${show({ seed, as: START_AS[seed % START_AS.length], rule: broken?.rule, known: broken?.known, detail: broken?.message, hits: out.hits, passed: m.passed, saves: out.saves, n: out.trace.length, list: broken ? list : undefined })}\n`);
    }
    await cleanup();
  }, 3_600_000);

  it('reach the save often enough to mean something', () => {
    expect(total.saves).toBeGreaterThan(WALKS / 3);
  });
  it.each(Object.entries(RULES) as [Rule, string][])('%s: %s', (rule) => {
    expect(found.filter((f) => f.rule === rule).map((f) => f.line)).toEqual([]);
  });
});

/** The shortest walk to each defect found by the random ones. "A…": known before this test. */
describe('replays', () => {
  const GOAL: Action[] = [['time', '1:50:00'], ['next']];
  const ANSWERS: Action[] = [['km', '45'], ['longest', '16'], ['consistent', 2]];
  const REVIEW: Action[] = [['next'], ['generated'], ['tick']];
  /** Plays the whole list, on past the defects in `past`, and says what broke. */
  const broken = async (account: Account, actions: Action[], ...past: string[]) => {
    const before = [...AVOID];
    AVOID.push(...past);
    const out = await replay(account, actions);
    AVOID.splice(0, AVOID.length, ...before);
    if (!out.broken) expect(out.trace).toEqual(actions); // every step was possible
    return out.broken && `${out.broken.rule}: ${out.broken.message}`;
  };
  afterEach(cleanup);

  it('a straight way through, with every step gone back and a VDOT update in the middle, breaks nothing', async () => {
    expect(
      await broken('planA', [
        ['tab', 'profile'], ['create'], ['goal', 1], ['time', '4:00:00'], ['next'], ['km', '60'], ['longest', '18,5'], ['consistent', 2], ['fast', 0], ['runs', 5], ['personal', 'heightCm', ''],
        ['next'], ['fm', 1], ['next'], ['generated'], ['back'], ['back'], ['back'], ['back'], ['tab', 'pace'], ['open', 'new'], ['result', 1, '43:00', 0], ['apply'], ['tab', 'today'], ['tab', 'plan'],
        ['tab', 'profile'], ['create'], ['next'], ['next'], ['next'], ['generated'], ['save'], ['tick'], ['day', 1], ['save'], ['generated'], ['tick'], ['save', 2, 'before'], ['save', null, null, 2], ['tab', 'plan'], ['tab', 'profile'],
      ]),
    ).toBeNull();
    expect([mine('plans').length, newestVdot()?.vdot, storedProfile()?.height_cm]).toEqual([2, 46, null]); // 44, and one update adds 2 at most
  });

  it('A1: a plan after a corrected result starts from the corrected one', async () => {
    expect(await broken('newA', [['tab', 'pace'], ['result', 1, '40:00', 0], ['create'], ['back'], ['result', 1, '50:00', 0], ['tab', 'today'], ['create'], ...GOAL, ...ANSWERS, ...REVIEW, ['save']])).toBeNull();
  });

  it('A28: after a save with a lost answer the tabs show the stored plan', async () => {
    expect(await broken('newA', [['tab', 'pace'], ['result', 1, '50:00', 0], ['create'], ...GOAL, ...ANSWERS, ...REVIEW, ['save', 4, 'server'], ['save', 1, 'after'], ['leave']])).toBeNull();
  });

  it('a result that the Pace tab shows is enough to create a plan from Today', async () => {
    expect(await broken('newA', [['tab', 'pace'], ['result', 1, '50:00', 0], ['tab', 'today'], ['create']])).toBeNull();
    expect(seen()).not.toContain(t('createPlan.noVdot'));
  });

  const LOST_INFO: Action[] = [['create'], ...GOAL, ['km', '45'], ['leave'], ['tab', 'profile'], ['open', 'info'], ['personal', 'weightKg', '61,5'], ['saveInfo', 1, 'after'], ['back']];
  it('a new weight whose save lost its answer is in the profile step of a plan begun before', async () => {
    expect(await broken('vdotA', [...LOST_INFO, ['create'], ['next']])).toBeNull();
  });
  it('and saving that plan does not bring the old weight back', async () => {
    expect(await broken('vdotA', [...LOST_INFO, ['create'], ['next'], ['longest', '16'], ['consistent', 2], ...REVIEW, ['save']], 'info')).toBeNull();
    expect(storedProfile()?.weight_kg).toBe(61.5);
  });

  it('a first result corrected after a save with a lost answer does not stay in the VDOT history', async () => {
    expect(await broken('newA', [['tab', 'pace'], ['result', 1, '40:00', 0], ['create'], ...GOAL, ...ANSWERS, ...REVIEW, ['save', 3, 'after'], ['leave', 1, 'offline'], ['result', 1, '50:00', 0], ['create'], ['next'], ...REVIEW, ['save']])).toBeNull();
  });

  const LOST_RESULT: Action[] = [['tab', 'pace'], ['open', 'new'], ['result', 1, '40:00', 0], ['apply', 3, 'after'], ['leave', 1, 'offline'], ['open', 'new'], ['result', 1, '44:30', 0]];
  it('a new result after one whose save lost its answer, the form closed offline in between, replaces that one (A67)', async () => {
    expect(await broken('vdotA', [...LOST_RESULT, ['apply']])).toBeNull();
    expect(mine('vdot_history').map((h) => h.vdot)).toEqual([44, 45.9]);
  });
  it('the same after the app has loaded again: the first one is on screen, so it stays', async () => {
    expect(await broken('vdotA', [...LOST_RESULT.slice(0, 5), ['away'], ['open', 'new'], ['result', 1, '44:30', 0]])).toBeNull();
    expect(seen()).toContain(t('newResult.keep', { vdot: '46,0' }));
    expect(mine('vdot_history').map((h) => h.vdot)).toEqual([44, 46]);
  });

  it('the goal step, left open until the race is too close, says so when the app comes to the front', async () => {
    expect(await broken('vdotA', [['create'], ['race', 84], ['time', '1:50:00'], ['day', 1]])).toBeNull();
    expect(seen()).toContain(t('errors.raceTooSoon', { weeks: 12 }));
  });
  it('the profile step, left open until the race is too close, says so when "Tiếp tục" is tapped', async () => {
    expect(await broken('vdotA', [['create'], ['race', 84], ...GOAL, ...ANSWERS, ['day', 1], ['next']])).toBeNull();
  });
  it('a race date moved because the race came too close is still there after going back', async () => {
    expect(await broken('vdotA', [['create'], ['race', 84], ...GOAL, ...ANSWERS, ...REVIEW, ['day', 1], ['save'], ['race', 90], ['next'], ['back'], ['back']])).toBeNull();
  });
});
