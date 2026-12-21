// A runner's whole training on the real database: results, corrections, plans and synced runs acting on each other, through
// the app's own data functions (apps/mobile/src/data). After every step the loaded data is compared with a plain model of
// spec 7.2, 7.5 and 7.6. More random walks: RUNNER_LIFE_SEEDS=1-40 npx vitest run --root supabase/functions/tests runnerLife -t walk
import { randomUUID } from 'node:crypto';

import {
  addDays, chooseRun, daysBetween, generatePlan, pacesForVdot, planDays, raceTimeForVdot, shownVdot, suggestFmPlan, vdotUpdate, weekday, weekRunKm,
  type FmPlanId, type IsoDate, type Plan, type PlanInput, type RaceResult, type RunLog,
} from '@paceplan/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, describe, expect, it, vi } from 'vitest';

import type { PlanData } from '../../../apps/mobile/src/data/planApi';
import { accessToken, admin, env } from './local';

type HealthRun = { uuid: string; startMs: number; endMs: number; durationS: number; distanceM: number; avgHr: number | null };
/** The signed-in runner of the moment and their Apple Health: what the mocks below give the app's code. */
const phone = vi.hoisted(() => ({ db: null as unknown, userId: '', health: null as null | { read: (sinceMs: number, anchor: string | null) => unknown } }));
vi.hoisted(() => {
  const kept = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k),
  } as Storage;
});
vi.mock('@/auth/supabase', () => ({
  get supabase() { return phone.db; },
  storedSession: () => ({ user: { id: phone.userId } }),
}));
vi.mock('@/auth/auth', () => ({ leaveIfAccountGone: async () => {} }));
vi.mock('@/auth/readStored', () => import('../../../apps/mobile/src/auth/readStored'));
vi.mock('@/monitoring/errors', () => ({ reportFailure: (...a: unknown[]) => console.error('reportFailure', ...a) }));
vi.mock('@/i18n/isoDate', () => import('../../../apps/mobile/src/i18n/isoDate'));
vi.mock('expo-sqlite/localStorage/install', () => ({}));
vi.mock('react-native', () => ({ Settings: { get: () => null } }));
vi.mock('../../../apps/mobile/modules/health-runs', () => ({
  isAvailable: () => true, deviceId: () => 'qa-phone', requestAccess: async () => {},
  readRuns: async (sinceMs: number, anchor: string | null) => phone.health?.read(sinceMs, anchor),
}));

import { setConnection } from '../../../apps/mobile/src/data/healthConnection';
import { syncHealth } from '../../../apps/mobile/src/data/healthSync';
import { loadPlanData, savePlan, saveProfile, type Profile } from '../../../apps/mobile/src/data/planApi';
import { addRuns, linkRuns } from '../../../apps/mobile/src/data/runsApi';
import { sessionPaces } from '../../../apps/mobile/src/data/sessionPaces.logic';
import { correctVdot, removeVdot, saveVdot } from '../../../apps/mobile/src/data/vdotApi';
import { fromIsoDate, toIsoDate } from '../../../apps/mobile/src/i18n/isoDate';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 }); // a busy machine must not look like a failure

const users: string[] = [];
afterAll(async () => {
  for (const id of users) await admin.auth.admin.deleteUser(id); // its rows go with it
});

type Entry = { vdot: number; day: IsoDate; result: RaceResult & { badConditions: boolean } };
type StoredRun = { uuid: string; startMs: number; endMs: number; date: IsoDate; distanceM: number; durationS: number; avgHr: number | null; tied: number | null; free: boolean };
type SavedPlan = { id: number; input: PlanInput; plan: Plan };
type Outcome = 'first' | 'raise' | 'lower' | 'keep';

/** Spec 7.5 in plain words, written apart from core's `vdotUpdate`. */
function rule(own: number, date: IsoDate, bad: boolean, before: Entry | undefined, on: IsoDate): { kind: Outcome; vdot: number } {
  if (!before) return { kind: 'first', vdot: own };
  const keep = { kind: 'keep' as const, vdot: before.vdot };
  if (daysBetween(date, on) > 84 || date <= before.result.date) return keep;
  const diff = Number((own - before.vdot).toFixed(1));
  if (diff < 0) return bad || diff >= -1 ? keep : { kind: 'lower', vdot: own };
  if (diff === 0 || daysBetween(before.day, on) < 21) return keep;
  return { kind: 'raise', vdot: Number(Math.min(own, before.vdot + 2).toFixed(1)) };
}

/** A result of about this VDOT. */
const resultOf = (vdot: number, date: IsoDate, distanceM = 10_000): RaceResult => ({ distanceM, durationS: Math.round(raceTimeForVdot(distanceM, vdot)), date });

class Life {
  id = '';
  /** Oldest first. */
  entries: Entry[] = [];
  plans: SavedPlan[] = [];
  runs = new Map<string, StoredRun>();
  profile: Profile | null = null;
  health = new Map<string, HealthRun>();
  private changes: { uuid: string; deleted: boolean }[] = [];
  private syncedPlan: number | null = null;
  private reported = 0;
  private writes = 0;
  log: string[] = [];
  data!: PlanData;

  constructor(public today: IsoDate) {}

  static async start(today: IsoDate) {
    const life = new Life(today);
    const { data, error } = await admin.auth.admin.createUser({ email: `qa-runner-life-db-${randomUUID()}@test.local`, email_confirm: true });
    if (error) throw error;
    life.id = data.user.id;
    users.push(life.id);
    phone.userId = life.id;
    phone.health = { read: (sinceMs, anchor) => life.readHealth(sinceMs, anchor) };
    life.signIn();
    setConnection(life.id, { planId: null, anchor: null, syncedAt: null });
    await life.check();
    return life;
  }

  signIn() {
    phone.db = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${accessToken(this.id)}` } } }) as SupabaseClient;
  }

  get active() { return this.plans.at(-1); }
  get newest() { return this.entries.at(-1); }

  wait(days: number) { this.today = addDays(this.today, days); this.log.push(`-- ${this.today}`); }

  /** The entry just written gets the runner's day: `now()` is the only clock the app has. Later writes of a day come later in it. */
  private async stamp() {
    const at = new Date(fromIsoDate(this.today).getTime() + 60_000 * ++this.writes); // just past local midnight: the day before in UTC
    const last = await admin.from('vdot_history').select('id').eq('user_id', this.id).order('id', { ascending: false }).limit(1).single();
    const res = await admin.from('vdot_history').update({ applied_at: at.toISOString(), applied_on: this.today }).eq('id', last.data?.id);
    if (res.error) throw res.error;
  }

  /** What useNewResultScreen does from "Tính" to "Cập nhật": the entry before, the day and the write are chosen the same way. */
  async result(r: RaceResult, bad = false, edit = false): Promise<Outcome> {
    this.log.push(`${edit ? 'correct' : 'result'} ${JSON.stringify(r)} own ${shownVdot(r.distanceM, r.durationS)}${bad ? ' bad' : ''}`);
    const own = shownVdot(r.distanceM, r.durationS);
    const wrong = edit ? this.data.vdotHistory[0] : null;
    const before = this.data.vdotHistory[wrong ? 1 : 0];
    const update = vdotUpdate({
      result: { vdot: own, date: r.date }, badConditions: bad,
      before: before ? { vdot: before.vdot, appliedOn: before.appliedOn, resultDate: before.result?.date ?? null } : null,
      on: wrong?.appliedOn ?? this.today,
    });
    if (update.kind === 'keep') {
      if (wrong) expect(await removeVdot(wrong)).toEqual({ ok: true });
    } else {
      const next = { result: r, badConditions: bad, vdot: update.vdot };
      expect(await (wrong ? correctVdot(wrong, next) : saveVdot({ userId: this.id, ...next }))).toEqual({ ok: true });
      if (!wrong) await this.stamp();
    }

    const replaced = edit ? this.entries.pop() : undefined;
    const day = replaced?.day ?? this.today;
    const want = rule(own, r.date, bad, this.newest, day);
    if (want.kind !== 'keep') this.entries.push({ vdot: want.vdot, day, result: { ...r, badConditions: bad } });
    await this.check();
    return want.kind;
  }
  correct(r: RaceResult, bad = false) { return this.result(r, bad, true); }

  /** Creates a plan at the VDOT in force, or with a first result when there is none. */
  async plan(form: Partial<PlanInput> & { goal: PlanInput['goal']; raceDate: IsoDate }, firstResult: RaceResult | null = null) {
    const vdot = firstResult ? shownVdot(firstResult.distanceM, firstResult.durationS) : (this.data.vdot as number);
    const input: PlanInput = {
      goalTimeS: form.goal === 'HM' ? 6600 : 13_800, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22, longestRunMin: 130,
      fastWorkouts6w: true, consistentWeeks: '6+', ...form, today: this.today, vdot,
    };
    this.log.push(`plan ${JSON.stringify(input)}`);
    const plan = generatePlan(input);
    const saved = await savePlan({ userId: this.id, input, plan, firstResult });
    expect(saved).toEqual({ ok: true, planId: expect.any(Number) });
    if (firstResult) {
      await this.stamp();
      this.entries.push({ vdot, day: this.today, result: { ...firstResult, badConditions: false } });
    }
    this.plans.push({ id: (saved as { planId: number }).planId, input, plan });
    await this.check();
    return this.active as SavedPlan;
  }

  // --- Apple Health
  private readHealth(sinceMs: number, anchor: string | null) {
    const recent = this.changes.slice(anchor === null ? 0 : Number(anchor));
    const deleted = anchor === null ? [] : recent.filter((c) => c.deleted).map((c) => c.uuid);
    const ids = new Set(recent.filter((c) => !c.deleted).map((c) => c.uuid));
    return { runs: [...this.health.values()].filter((r) => ids.has(r.uuid) && r.startMs >= sinceMs), deleted, anchor: String(this.changes.length) };
  }
  /** A run of `km` in the watch at `hour` of the runner's day; iOS ids are in capitals. */
  run(date: IsoDate, hour: number, km: number, avgHr: number | null = null) {
    const uuid = randomUUID().toUpperCase();
    const startMs = fromIsoDate(date).getTime() + hour * 3_600_000;
    const durationS = Math.round(km * 340);
    this.health.set(uuid, { uuid, startMs, endMs: startMs + durationS * 1000 + 90_000, durationS, distanceM: km * 1000, avgHr });
    this.changes.push({ uuid, deleted: false });
    this.log.push(`run ${date} ${hour}h ${km} km`);
    return uuid.toLowerCase();
  }
  deleteInHealth(uuid: string) {
    const id = uuid.toUpperCase();
    const run = this.health.get(id) as HealthRun;
    this.health.delete(id);
    this.changes.push({ uuid: id, deleted: true });
    this.log.push(`delete ${uuid}`);
    return run;
  }
  allowHeartRate(bpm: number) {
    for (const r of this.health.values()) r.avgHr ??= bpm;
    this.log.push(`heart rate ${bpm}`);
  }
  async sync(full = false) {
    this.log.push(`sync${full ? ' full' : ''}`);
    const { id, plan } = this.active as SavedPlan;
    const { first, last } = planDays(plan);
    expect(await syncHealth(this.id, { id, first, last }, full)).toMatchObject({ ok: true });

    // This Health reports deletions only after an anchor. A full read asks for them too; a new plan starts without one.
    const samePlan = this.syncedPlan === id;
    const anchored = !full && samePlan;
    const gone: StoredRun[] = [];
    if (samePlan) {
      for (const c of this.changes.slice(this.reported)) {
        const uuid = c.uuid.toLowerCase();
        const run = this.runs.get(uuid);
        if (!c.deleted || !run || run.date < first) continue;
        this.runs.delete(uuid);
        gone.push(run);
      }
    }
    const read = new Set(this.changes.slice(anchored ? this.reported : 0).map((c) => c.uuid));
    for (const r of this.health.values()) {
      const uuid = r.uuid.toLowerCase();
      const date = toIsoDate(new Date(r.startMs));
      if (!read.has(r.uuid) || date < first || date > last) continue;
      const stored = this.runs.get(uuid);
      if (stored) stored.avgHr ??= r.avgHr;
      // The same run under another id: a stored run stays (spec 7.6). Runs of these tests overlap only when they start together.
      else if (![...this.runs.values()].some((s) => s.startMs === r.startMs)) {
        const before = gone.find((g) => g.startMs === r.startMs); // written again: it keeps the runner's answer
        this.runs.set(uuid, { uuid, startMs: r.startMs, endMs: r.endMs, date, distanceM: Math.round(r.distanceM), durationS: r.durationS, avgHr: r.avgHr, tied: before?.tied ?? null, free: before?.free ?? false });
      }
    }
    this.syncedPlan = id;
    this.reported = this.changes.length;
    await this.check();
  }

  /** The runs the session screen of `date` lets the runner pick (useSessionScreen `canPick`). */
  offered(date: IsoDate) {
    const mine = Object.values(this.data.active?.sessionIds ?? {});
    return this.data.runs.filter((r) => r.date === date && (r.sessionId === null || mine.includes(r.sessionId) || this.data.tiedByApp.includes(r.uuid)));
  }
  /** A tap on a run in the session screen of its day. */
  async tap(uuid: string) {
    this.log.push(`tap ${uuid}`);
    const run = this.data.runs.find((r) => r.uuid === uuid) as RunLog;
    const sessionId = (this.data.active as NonNullable<PlanData['active']>).sessionIds[run.date];
    expect(this.offered(run.date).map((r) => r.uuid)).toContain(uuid);
    const held = [...this.runs.values()].find((r) => this.tie(r) === sessionId);
    expect(await linkRuns(this.id, chooseRun(this.data.runs, run, sessionId))).toEqual({ ok: true });

    if (held) Object.assign(held, { tied: null, free: held.uuid === uuid }); // a tap on the tied run releases it for good
    if (held?.uuid !== uuid) Object.assign(this.runs.get(uuid) as StoredRun, { tied: sessionId, free: false });
    await this.check();
  }
  /** The runs the active plan sees, oldest first: from the Monday of its first week. */
  private seen() {
    const first = this.active && planDays(this.active.plan).first;
    const from = first ? addDays(first, -weekday(first)) : '9999';
    return [...this.runs.values()].filter((r) => r.date >= from).sort((a, b) => a.startMs - b.startMs);
  }
  /** Spec 7.6: the runner's pick, else the only run of a session's day; a released run is not tied again by itself. */
  private tie(run: StoredRun): number | null {
    if (run.tied !== null || run.free) return run.tied;
    const alone = this.seen().filter((r) => r.date === run.date).length === 1;
    return alone ? (this.data.pastRaces[run.date] ?? this.data.active?.sessionIds[run.date] ?? null) : null;
  }

  async saveProfile(profile: Profile) {
    this.log.push('profile');
    expect(await saveProfile(this.id, profile)).toEqual({ ok: true });
    this.profile = profile;
    await this.check();
  }

  /** The paces a session of `date` must have: the latest VDOT applied on or before it, or the first one, plus its week's offset. */
  paces(date: IsoDate, offset: number) {
    const inForce = this.entries.filter((e) => e.day <= date).at(-1) ?? this.entries[0];
    return pacesForVdot(inForce.vdot + offset);
  }

  /** Reads everything again as the app does and compares it with the model. */
  async check() {
    const loaded = await loadPlanData();
    if (!loaded.ok) throw new Error(`load: ${loaded.error}\n${this.log.join('\n')}`);
    this.data = loaded.data;
    const { data } = this;
    const why = this.log.join('\n');

    // 1. One active plan, equal to what was saved; the archived ones whole.
    const plans = await admin.from('plans').select('id, status, input, planned_sessions(id, session_date, kind, steps, week_index)').eq('user_id', this.id).order('id');
    expect(plans.data?.map((p) => [p.id, p.status, p.input]), why).toEqual(this.plans.map((p, i) => [p.id, i === this.plans.length - 1 ? 'active' : 'archived', p.input]));
    plans.data?.forEach((p, i) => {
      const rows = p.planned_sessions.map((s) => ({ week: s.week_index, date: s.session_date, kind: s.kind, steps: s.steps })).sort((a, b) => a.date.localeCompare(b.date));
      expect(rows, why).toEqual(this.plans[i].plan.weeks.flatMap((w) => w.sessions.map((s) => ({ week: w.index, date: s.date, kind: s.kind, steps: s.steps }))));
    });
    expect(data.active && { id: data.active.id, input: data.active.input, plan: data.active.plan }, why).toEqual(this.active ?? null);
    const stored = plans.data?.at(-1)?.planned_sessions ?? [];
    expect(data.active?.sessionIds ?? {}, why).toEqual(Object.fromEntries(stored.map((s) => [s.session_date, s.id])));

    // The races run before the next plan was made.
    const past = this.plans.slice(0, -1).flatMap((p, i) => {
      const race = plans.data?.[i]?.planned_sessions.find((s) => s.kind === 'race');
      return race && p.input.raceDate <= this.plans[i + 1].input.today ? [[p.input.raceDate, race.id]] : [];
    });
    expect(data.pastRaces, why).toEqual(Object.fromEntries(past));

    // 2. The VDOT list, and no result or entry beside it.
    const list = [...this.entries].reverse();
    expect(data.vdotHistory.map(({ vdot, appliedOn, result }) => ({ vdot, day: appliedOn, result: result && { ...result, id: undefined } })), why).toEqual(list);
    expect(data.vdot, why).toBe(list[0]?.vdot ?? null);
    const results = await admin.from('results').select('id').eq('user_id', this.id);
    expect(results.data?.map((r) => r.id).sort(), why).toEqual(data.vdotHistory.map((e) => e.result?.id).sort());

    // 3. Paces on every day of the plan, session or not. An FM week trains below the plan's VDOT by its block's offset.
    if (this.active && data.active) {
      const { input, plan } = this.active;
      const weeks = data.active.plan.weeks;
      plan.weeks.forEach((w, i) => {
        const offset = w.vdot === undefined ? 0 : Math.round(w.vdot - input.vdot);
        for (let d = 0; d < w.days; d++) {
          const date = addDays(w.start, d);
          const got = sessionPaces(data, weeks[i], date);
          const want = this.paces(date, offset);
          expect(got && [got.E.fast, got.E.slow, got.M, got.T, got.I, got.R].map((p) => p.toFixed(3)), `${date}\n${why}`)
            .toEqual([want.E.fast, want.E.slow, want.M, want.T, want.I, want.R].map((p) => p.toFixed(3)));
        }
      });
    }

    // 4. Runs: the answers in the database, the ties shown, one run a session, and the week km.
    const rows = await admin.from('run_logs').select('health_uuid, run_date, avg_hr, session_id, free_run').eq('user_id', this.id);
    const byId = <T extends { uuid: string }>(xs: T[]) => xs.sort((a, b) => a.uuid.localeCompare(b.uuid));
    expect(byId((rows.data ?? []).map((r) => ({ uuid: r.health_uuid, date: r.run_date, hr: r.avg_hr, tied: r.session_id, free: r.free_run }))), why)
      .toEqual(byId([...this.runs.values()].map((r) => ({ uuid: r.uuid, date: r.date, hr: r.avgHr, tied: r.tied, free: r.free }))));
    expect(data.runs, why).toEqual(this.seen().map((r) => ({
      uuid: r.uuid, startedAt: new Date(r.startMs).toISOString(), date: r.date, distanceM: r.distanceM, durationS: r.durationS, endedAt: new Date(r.endMs).toISOString(), avgHr: r.avgHr, sessionId: this.tie(r), freeRun: r.free,
    })));
    expect(data.tiedByApp, why).toEqual(this.seen().filter((r) => this.tie(r) !== r.tied).map((r) => r.uuid));
    const ties = data.runs.flatMap((r) => r.sessionId ?? []);
    expect(new Set(ties).size, why).toBe(ties.length);
    if (this.active) {
      const { first, last } = planDays(this.active.plan);
      const races: Record<IsoDate, number> = { ...data.pastRaces, [last]: data.active?.sessionIds[last] as number };
      // Until a run is tied to the race of a day, none of that day counts unless it was picked for something else.
      const counts = (r: StoredRun) => {
        const race = races[r.date];
        return race === undefined || (this.tie(r) !== race && (this.tie(r) !== null || this.seen().some((o) => this.tie(o) === race)));
      };
      for (let monday = addDays(first, -weekday(first)); monday <= last; monday = addDays(monday, 7)) {
        const m = this.seen().filter((r) => r.date >= monday && r.date <= addDays(monday, 6) && counts(r)).reduce((sum, r) => sum + r.distanceM, 0);
        expect(weekRunKm(monday, data.runs, races), `${monday}\n${why}`).toBeCloseTo(m / 1000, 1);
      }
    }
    expect(data.profile, why).toEqual(this.profile);
  }
}

const START = '2027-01-06';
const at = (n: number) => addDays(START, n);

/** VDOT list as shown, newest first. */
const shown = (life: Life) => life.data.vdotHistory.map((e) => `${e.vdot} ${e.appliedOn}`);
const answers = (life: Life) => Object.fromEntries(life.data.runs.map((r) => [r.uuid, r.freeRun ? 'free' : r.sessionId]));
const paceT = (life: Life, date: IsoDate) => {
  const week = life.data.active?.plan.weeks.find((w) => w.start <= date && date <= addDays(w.start, w.days - 1));
  return week && sessionPaces(life.data, week, date)?.T.toFixed(6);
};
const T = (vdot: number) => pacesForVdot(vdot).T.toFixed(6);
const FM_2Q = { goal: 'FM', fmPlan: '2Q', raceDate: '2027-05-30' } as const; // block 1 trains 2 below the VDOT, from 07/03 1 below, from 18/04 at it

// `check` runs after every step, so a story only states what its own point is.
describe('stories', () => {
  it('results through a 2Q plan: too soon, capped, used up, noise, bad conditions, lower', async () => {
    const life = await Life.start(START);
    await life.plan(FM_2Q, resultOf(50, at(-3)));
    await life.saveProfile({ displayName: 'Nguyễn Ý', birthYear: 1990, sex: null, weightKg: 61.5, heightCm: null });
    life.wait(20);
    expect(await life.result(resultOf(53, at(19)))).toBe('keep');
    life.wait(1);
    expect(await life.result(resultOf(53, at(19)))).toBe('raise');
    expect(await life.result(resultOf(53, at(19)))).toBe('keep');
    life.wait(1);
    expect(await life.result(resultOf(51, at(22)))).toBe('keep');
    expect(await life.result(resultOf(45, at(22)), true)).toBe('keep');
    expect(await life.result(resultOf(50.9, at(22)))).toBe('lower');
    expect(shown(life)).toEqual([`50.9 ${at(22)}`, `52 ${at(21)}`, `50 ${START}`]);
    expect([20, 21, 22].map((n) => paceT(life, at(n)))).toEqual([T(48), T(50), T(48.9)]);
    expect(['2027-04-10', '2027-05-25'].map((d) => paceT(life, d))).toEqual([T(49.9), T(50.9)]);
  });

  it('the newest entry corrected again and again always starts from the entry before it', async () => {
    const life = await Life.start(START);
    await life.plan(FM_2Q, resultOf(50, at(-3)));
    life.wait(30);
    await life.result(resultOf(51.5, at(29)));
    life.wait(9);
    const id = life.data.vdotHistory[0].id;
    expect(await life.correct(resultOf(60, at(29)))).toBe('raise'); // 52, not 53.5
    expect(await life.correct(resultOf(60, at(30), 21_097.5))).toBe('raise'); // still 52, not 54
    expect(await life.correct(resultOf(46, at(10), 5000))).toBe('lower');
    expect(await life.correct(resultOf(51, at(10), 5000), true)).toBe('raise'); // against 50, not 46
    expect(life.data.vdotHistory[0]).toMatchObject({ id, vdot: 51, appliedOn: at(30), result: { date: at(10), distanceM: 5000, badConditions: true } });
    expect([29, 30].map((n) => paceT(life, at(n)))).toEqual([T(48), T(49)]);
  });

  it('a removed entry gives the 3 weeks back their old start, and the same result can be entered again', async () => {
    const life = await Life.start(START);
    await life.plan(FM_2Q, resultOf(50, at(-3)));
    life.wait(10);
    expect(await life.result(resultOf(47, at(9)))).toBe('lower'); // a typing mistake for 52
    life.wait(10);
    expect(await life.correct(resultOf(52, at(9)))).toBe('keep'); // 10 days after the first entry: too soon then
    expect(shown(life)).toEqual([`50 ${START}`]);
    expect(await life.result(resultOf(52, at(9)))).toBe('keep'); // day 20
    life.wait(1);
    expect(await life.result(resultOf(52, at(9)))).toBe('raise'); // day 21, though the removed entry was 11 days ago
    expect(shown(life)).toEqual([`52 ${at(21)}`, `50 ${START}`]);
  });

  it('the first entry corrected twice moves every week of a plan made at the wrong VDOT', async () => {
    const life = await Life.start(START);
    await life.plan({ goal: 'FM', fmPlan: 'cycle4', raceDate: at(180) }, resultOf(56, at(-3)));
    const first = life.active?.plan.weeks.find((w) => w.vdot !== undefined)?.start as IsoDate;
    expect(paceT(life, first)).toBe(T(53));
    life.wait(5);
    expect(await life.correct(resultOf(44, at(-60)))).toBe('first');
    expect(await life.correct(resultOf(47.3, at(-90)), true)).toBe('first');
    expect([first, at(5), at(100), at(175)].map((d) => paceT(life, d))).toEqual([44.3, 44.3, 45.3, 46.3].map(T));
    expect(shown(life)).toEqual([`47.3 ${START}`]);
  });

  it('two entries on one day: the later one counts, and its removal brings the first back', async () => {
    const life = await Life.start(START);
    await life.plan({ goal: 'HM', raceDate: at(130) }, resultOf(50, at(-3)));
    await life.result(resultOf(47, at(-1)));
    await life.result(resultOf(44, START));
    expect(shown(life)).toEqual([`44 ${START}`, `47 ${START}`, `50 ${START}`]);
    expect(await life.correct(resultOf(45.5, START))).toBe('lower');
    expect(paceT(life, START)).toBe(T(45.5));
    expect(await life.correct(resultOf(46.5, START))).toBe('keep');
    expect(await life.correct(resultOf(49, START))).toBe('keep');
    expect(shown(life)).toEqual([`50 ${START}`]);
    expect(paceT(life, START)).toBe(T(50));
  });

  it('every kind of plan, one after another, each read back as saved', async () => {
    const life = await Life.start(START);
    await life.plan({ goal: 'HM', raceDate: at(182), runsPerWeek: 7 }, resultOf(47.7, at(-3)));
    const kinds: FmPlanId[] = ['2Q', 'cycle4', 'cycle5', 'basic', 'final18', 'final18Time', 'final12'];
    for (const [i, fmPlan] of kinds.entries()) {
      life.wait(3);
      await life.plan({ goal: 'FM', fmPlan, raceDate: addDays(life.today, fmPlan === 'final12' ? 88 : 130 + i), currentKmPerWeek: 80.5, longestRunMin: 137 });
    }
    life.wait(1);
    await life.plan({ goal: 'HM', raceDate: addDays(life.today, 84), runsPerWeek: 3 }); // sooner than most before it
    expect(life.plans).toHaveLength(9);
  });

  it('a plan made at a VDOT that is then corrected away keeps its blocks on the VDOT that comes back', async () => {
    const life = await Life.start(START);
    await life.plan({ goal: 'HM', raceDate: at(120) }, resultOf(50, at(-3)));
    life.wait(25);
    await life.result(resultOf(52, at(24)));
    await life.plan({ goal: 'FM', fmPlan: '2Q', raceDate: at(25 + 126) });
    expect(life.active?.input.vdot).toBe(52);
    const week = life.active?.plan.weeks.find((w) => w.vdot === 50)?.start as IsoDate;
    expect(paceT(life, week)).toBe(T(50));
    expect(await life.correct(resultOf(50.0, at(24)))).toBe('keep');
    expect(paceT(life, week)).toBe(T(48));
  });

  it('two runs on a day: pick, release, pick the other; a heart rate that comes later keeps the answer', async () => {
    const life = await Life.start(START);
    await life.plan({ goal: 'HM', raceDate: at(130), runsPerWeek: 7 }, resultOf(50, at(-3)));
    life.wait(8);
    const a = life.run(at(8), 6, 8.3);
    await life.sync();
    const session = life.data.active?.sessionIds[at(8)];
    expect(answers(life)).toEqual({ [a]: session }); // the only run ties itself
    const b = life.run(at(8), 18, 3.1);
    await life.sync();
    expect(answers(life)).toEqual({ [a]: null, [b]: null });
    await life.tap(a);
    await life.tap(a);
    expect(answers(life)).toEqual({ [a]: 'free', [b]: null });
    await life.tap(a);
    await life.tap(b);
    expect(answers(life)).toEqual({ [a]: null, [b]: session });
    life.allowHeartRate(151);
    await life.sync(true);
    expect(answers(life)).toEqual({ [a]: null, [b]: session });
    expect(life.data.runs.map((r) => r.avgHr)).toEqual([151, 151]);
    // The upload sent again after its answer was lost: what is stored stays.
    expect(await addRuns(life.id, life.data.runs.map((r) => ({ ...r, avgHr: null })))).toEqual({ ok: true });
    await life.check();
  });

  it('a run picked for a session stays with its archived plan, and the new plan of that day does not offer it', async () => {
    const life = await Life.start(START);
    const old = await life.plan({ goal: 'HM', raceDate: at(130), runsPerWeek: 7 }, resultOf(50, at(-3)));
    life.wait(8);
    const [a, b] = [life.run(at(8), 6, 12.4), life.run(at(8), 18, 4.2)];
    await life.sync();
    await life.tap(a);
    const oldSession = life.data.active?.sessionIds[at(8)];
    await life.plan({ goal: 'HM', raceDate: at(100), runsPerWeek: 7 });
    const session = life.data.active?.sessionIds[at(8)];
    expect(session).toEqual(expect.any(Number));
    expect(session).not.toBe(oldSession);
    await life.sync(); // a new plan reads everything again
    expect(answers(life)).toEqual({ [a]: oldSession, [b]: null });
    expect(life.offered(at(8)).map((r) => r.uuid)).toEqual([b]);
    await life.tap(b);
    expect(answers(life)).toEqual({ [a]: oldSession, [b]: session });
    const rows = await admin.from('run_logs').select('planned_sessions(plan_id)').eq('health_uuid', a).single();
    expect(rows.data?.planned_sessions).toEqual({ plan_id: old.id });
    life.wait(1);
    await life.plan({ goal: 'HM', raceDate: at(120), runsPerWeek: 7 }); // from the next day on: both runs are still in its week
    expect(answers(life)).toEqual({ [a]: oldSession, [b]: session });
    life.wait(7);
    await life.plan({ goal: 'HM', raceDate: at(120), runsPerWeek: 7 }); // the week after
    expect(life.data.runs).toEqual([]);
  });

  it('a new plan on the day of the race: the race run stays with the old plan and out of the week km (B44)', async () => {
    const life = await Life.start(START);
    await life.plan({ goal: 'HM', raceDate: at(90), runsPerWeek: 7 }, resultOf(50, at(-3)));
    const race = life.data.active?.sessionIds[at(90)];
    life.wait(90);
    const a = life.run(at(90), 6, 21.1);
    await life.sync();
    expect(answers(life)).toEqual({ [a]: race });
    await life.plan({ goal: 'HM', raceDate: at(200), runsPerWeek: 7 });
    expect(answers(life)).toEqual({ [a]: race });
    const monday = addDays(at(90), -weekday(at(90)));
    expect(weekRunKm(monday, life.data.runs, life.data.pastRaces)).toBe(0);
    // The app tied it, not the runner: it can still be picked for the session of today.
    await life.tap(a);
    expect(answers(life)).toEqual({ [a]: life.data.active?.sessionIds[at(90)] });
    expect(weekRunKm(monday, life.data.runs, life.data.pastRaces)).toBeCloseTo(21.1);
  });

  it('the tied run deleted in Apple Health leaves the session, and its copy ties again', async () => {
    const life = await Life.start(START);
    await life.plan({ goal: 'HM', raceDate: at(130), runsPerWeek: 7 }, resultOf(50, at(-3)));
    life.wait(8);
    const [a, b] = [life.run(at(8), 6, 12.4), life.run(at(8), 18, 4.2)];
    await life.sync();
    await life.tap(a);
    const session = life.data.active?.sessionIds[at(8)];
    const gone = life.deleteInHealth(a);
    await life.sync();
    expect(answers(life)).toEqual({ [b]: session }); // never answered, and now alone
    const copy = life.run(at(8), 6, gone.distanceM / 1000);
    await life.sync();
    expect(answers(life)).toEqual({ [b]: null, [copy]: null });
    await life.tap(copy);
    expect(answers(life)).toEqual({ [b]: null, [copy]: session });
  });
});

describe('a run that an app deletes and writes again (A79)', () => {
  it.each(['picked', 'released'])('keeps the answer when it was %s', async (answer) => {
    const life = await Life.start(START);
    await life.plan({ goal: 'HM', raceDate: at(130), runsPerWeek: 7 }, resultOf(50, at(-3)));
    life.wait(8);
    const [a, b] = [life.run(at(8), 6, 12.4), life.run(at(8), 18, 4.2)];
    await life.sync();
    await life.tap(a);
    if (answer === 'released') await life.tap(a);
    const session = life.data.active?.sessionIds[at(8)];
    const before = life.deleteInHealth(a);
    const again = life.run(at(8), 6, before.distanceM / 1000);
    await life.sync();
    expect(answers(life)).toEqual({ [again]: answer === 'picked' ? session : 'free', [b]: null });
  });
});

describe('an answer for a run that is gone (A32)', () => {
  it('fails and does not bring the run back', async () => {
    const life = await Life.start(START);
    await life.plan({ goal: 'HM', raceDate: at(130), runsPerWeek: 7 }, resultOf(50, at(-3)));
    life.wait(8);
    const a = life.run(at(8), 6, 12.4);
    await life.sync();
    const stale = life.data.runs[0]; // on the screen of a phone that has not loaded again
    life.deleteInHealth(a);
    await life.sync();
    expect(await linkRuns(life.id, [{ ...stale, sessionId: null, freeRun: true }])).toEqual({ ok: false, error: 'failed' });
    await life.check();
  });
});

// Two phones of one runner: requests that cross, and what one phone does with a list the other has changed.
describe('two phones', () => {
  const RESULT = resultOf(50, at(-3));
  const OTHER = resultOf(52, at(-2));
  const save = (life: Life, result: RaceResult, vdot: number) => saveVdot({ userId: life.id, result, badConditions: false, vdot });
  const reload = async () => {
    const loaded = await loadPlanData();
    if (!loaded.ok) throw new Error(loaded.error);
    return loaded.data;
  };
  /** Every stored result and entry, in the words of the runner. */
  const stored = async (life: Life) => {
    const res = await admin.from('results').select('distance_m, duration_s, vdot_history(vdot)').eq('user_id', life.id).order('id');
    const entries = await admin.from('vdot_history').select('id', { count: 'exact', head: true }).eq('user_id', life.id);
    return { results: res.data?.map((x) => [x.duration_s, x.vdot_history.map((h) => h.vdot)]), entries: entries.count };
  };
  const orphan = (life: Life, result: RaceResult) =>
    admin.from('results').insert({ user_id: life.id, distance_m: result.distanceM, duration_s: result.durationS, result_date: result.date, source: 'pace' });

  it('the same result saved by five requests at once, and again later, counts once', async () => {
    const life = await Life.start(START);
    const saved = await Promise.all(Array.from({ length: 5 }, () => save(life, RESULT, 50)));
    expect(saved).toEqual(saved.map(() => ({ ok: true })));
    expect(await save(life, RESULT, 50)).toEqual({ ok: true });
    expect(await stored(life)).toEqual({ results: [[RESULT.durationS, [50]]], entries: 1 });
  });

  it('an entry corrected on both phones at once to a result that is stored but unused takes it over', async () => {
    const life = await Life.start(START);
    await save(life, RESULT, 50);
    const [entry] = (await reload()).vdotHistory;
    expect((await orphan(life, OTHER)).error).toBeNull(); // left by a removal that lost its second request
    const fix = () => correctVdot(entry, { result: OTHER, badConditions: false, vdot: 52 });
    expect(await Promise.all([fix(), fix()])).toEqual([{ ok: true }, { ok: true }]);
    expect(await fix()).toEqual({ ok: true }); // and a retry with the old list
    expect(await stored(life)).toEqual({ results: [[OTHER.durationS, [52]]], entries: 1 });
    expect((await reload()).vdotHistory).toMatchObject([{ id: entry.id, vdot: 52, appliedOn: entry.appliedOn, result: OTHER }]);
  });

  it('an entry corrected to the result the other phone has just saved leaves that result once', async () => {
    const life = await Life.start(START);
    await save(life, RESULT, 50);
    const [entry] = (await reload()).vdotHistory;
    await save(life, OTHER, 52);
    expect(await correctVdot(entry, { result: OTHER, badConditions: false, vdot: 52 })).toEqual({ ok: true });
    expect(await stored(life)).toEqual({ results: [[OTHER.durationS, [52]]], entries: 1 });
  });

  it('a removal sent again does not take the result from the entry saved since', async () => {
    const life = await Life.start(START);
    await save(life, RESULT, 50);
    const [entry] = (await reload()).vdotHistory;
    await admin.from('vdot_history').delete().eq('id', entry.id); // the first try, cut off after its first request
    await save(life, RESULT, 50);
    expect(await removeVdot(entry)).toEqual({ ok: true });
    expect(await stored(life)).toEqual({ results: [[RESULT.durationS, [50]]], entries: 1 });
  });

  it('a VDOT keeps its day after a flight: written in one time zone, read in another', async () => {
    const life = await Life.start(START);
    const home = process.env.TZ;
    try {
      process.env.TZ = 'Pacific/Kiritimati'; // 26 hours ahead of the other zone, so never the same day there
      const day = toIsoDate(new Date());
      await save(life, RESULT, 50);
      expect(toIsoDate(new Date())).toBe(day); // not run across midnight
      process.env.TZ = 'Etc/GMT+12';
      expect(toIsoDate(new Date())).not.toBe(day);
      expect((await reload()).vdotHistory[0].appliedOn).toBe(day);
    } finally {
      if (home === undefined) delete process.env.TZ;
      else process.env.TZ = home;
    }
  });
});

/** Seeded numbers from 0 to 1 (mulberry32). */
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
};
const [from, to = from] = (process.env.RUNNER_LIFE_SEEDS ?? '1-2').split('-').map(Number);

describe('walk', () => {
  it.each(Array.from({ length: to - from + 1 }, (_, i) => from + i))('26 weeks at random, seed %i', async (seed) => {
    const rnd = random(seed);
    const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
    const pick = <T,>(xs: readonly T[]) => xs[int(0, xs.length - 1)];
    const life = await Life.start(START);
    const used = new Set<string>();
    const newPlan = async (first: RaceResult | null = null) => {
      const goal = pick(['HM', 'FM', 'FM'] as const);
      const form = {
        goal, raceDate: addDays(life.today, int(84, 182)), runsPerWeek: int(goal === 'HM' ? 3 : 5, goal === 'HM' ? 7 : 6) as PlanInput['runsPerWeek'],
        longRunDay: int(0, 6) as PlanInput['longRunDay'], currentKmPerWeek: int(400, 1100) / 10, longestRunKm: int(15, 30), longestRunMin: int(100, 180),
      };
      if (goal === 'HM') return life.plan({ ...form, longestRunMin: undefined }, first);
      const vdot = first ? shownVdot(first.distanceM, first.durationS) : (life.data.vdot as number);
      const { offered } = suggestFmPlan({ goalTimeS: 13_800, fastWorkouts6w: true, consistentWeeks: '6+', ...form, today: life.today, vdot });
      return life.plan({ ...form, fmPlan: pick(offered).id }, first);
    };
    const someResult = (on: IsoDate) => {
      const base = life.newest?.vdot ?? 45;
      const vdot = Math.min(84, Math.max(30.2, base + pick([-6, -3, -1.1, -1, -0.5, 0, 0.1, 0.6, 1.9, 2, 2.1, 5])));
      return resultOf(vdot, addDays(on, -pick([0, 0, 0, 1, 2, 5, 12, 30, 83, 84, 85])), pick([5000, 10_000, 21_097.5, 8046.72]));
    };
    await newPlan(resultOf(int(320, 600) / 10, addDays(START, -int(0, 40))));
    while (life.today < addDays(START, 182)) {
      const dice = rnd();
      if (life.today > (life.active as SavedPlan).input.raceDate) await newPlan();
      else if (dice < 0.16) await life.result(someResult(life.today), rnd() < 0.2);
      else if (dice < 0.36) await life.correct(someResult((life.newest as Entry).day), rnd() < 0.2);
      else if (dice < 0.42) await newPlan();
      else if (dice < 0.62) {
        const slots = [6, 12, 19].filter((h) => !used.has(`${life.today} ${h}`) && rnd() < 0.55); // two runs at one hour are one run
        for (const hour of slots) {
          used.add(`${life.today} ${hour}`);
          life.run(life.today, hour, int(30, 210) / 10, rnd() < 0.5 ? int(120, 180) : null);
        }
        await life.sync();
      } else if (dice < 0.76) {
        const taps = life.data.runs.filter((r) => life.data.active?.sessionIds[r.date] !== undefined && life.offered(r.date).includes(r));
        if (taps.length) await life.tap(pick(taps.slice(-6)).uuid);
      } else if (dice < 0.81) {
        const mine = [...life.health.values()];
        if (mine.length) {
          const gone = life.deleteInHealth(pick(mine.slice(-6)).uuid);
          if (rnd() < 0.7) await life.sync();
          if (rnd() < 0.5) {
            life.run(toIsoDate(new Date(gone.startMs)), new Date(gone.startMs).getHours(), gone.distanceM / 1000, gone.avgHr); // iOS gives it a new id
            await life.sync();
          }
        }
      } else if (dice < 0.84) {
        life.allowHeartRate(int(120, 180));
        await life.sync(true);
      } else if (dice < 0.86) {
        await life.saveProfile({ displayName: pick([null, 'Nguyễn']), birthYear: 1990, sex: pick([null, 'female']), weightKg: int(400, 900) / 10, heightCm: null });
      } else life.wait(pick([1, 1, 2, 6, 7, 10, 20, 21]));
    }
  });
});
