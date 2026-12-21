import { addDays, generatePlan, mondayWeeks, sessionsKm, weekSessionsKm, type IsoDate, type PlanInput } from '@paceplan/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import * as router from 'expo-router';
import type { Context } from 'react';
import { AppState, View, type AppStateStatus } from 'react-native';

import { storedSession, supabase } from '@/auth/supabase';
import { setConnection } from '@/data/healthConnection';
import { HealthSyncProvider } from '@/data/HealthSyncProvider';
import { PlanDataProvider } from '@/data/PlanDataProvider';
import { toPlanRows } from '@/data/planRows.logic';
import i18n from '@/i18n';
import { formatDate } from '@/i18n/formatDate';
import { fromIsoDate } from '@/i18n/isoDate';
import { spokenText } from '@/i18n/spoken.logic';
import PlanScreen from '@/screens/plan/PlanScreen';
import RunScreen from '@/screens/run/RunScreen';
import SessionScreen from '@/screens/session/SessionScreen';
import TodayScreen from '@/screens/today/TodayScreen';

import { readRuns, type HealthRun } from '../../modules/health-runs';

// Today, Plan, Session and Run must tell the same story about the same runs (spec 6, 7.6). All four are rendered together
// with their real hooks, the real providers and the real sync; only the database, Apple Health and the router are stand-ins.

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => {
  const { createContext, use } = jest.requireActual<typeof import('react')>('react');
  const Params = createContext({});
  return { Params, useRouter: () => ({ navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => use(Params) };
});
jest.mock('@/auth/SessionProvider', () => ({ useSession: () => ({ session: { user: { id: 'u1' } } }) }));
/** The route parameters, one set per screen: the four are on screen at once. */
const { Params } = router as unknown as { Params: Context<object> };

type Row = Record<string, unknown>;
let db: Record<string, Row[]>;
/** The few PostgREST calls that these screens make, on rows in memory. */
const table = (name: string) => {
  const tests: ((r: Row) => boolean)[] = [];
  let single = false;
  let write: (() => unknown) | null = null;
  const found = () => db[name].filter((r) => tests.every((ok) => ok(r)));
  const where = (ok: (r: Row) => boolean) => (tests.push(ok), query);
  const query = {
    select: () => query,
    order: () => query,
    range: () => query, // no test has a full page
    eq: (key: string, value: unknown) => where((r) => r[key] === value),
    gte: (key: string, value: string) => where((r) => String(r[key]) >= value),
    in: (key: string, values: unknown[]) => where((r) => values.includes(r[key])),
    maybeSingle: () => ((single = true), query),
    delete: () => ((write = () => (db[name] = db[name].filter((r) => !found().includes(r)))), query),
    update: (values: Row) => ((write = () => found().map((r) => Object.assign(r, values))), query),
    upsert: (rows: Row[], { ignoreDuplicates = false }) => {
      write = () =>
        rows.forEach((row) => {
          const old = db[name].find((r) => r.health_uuid === row.health_uuid);
          if (!old) db[name].push({ session_id: null, free_run: false, ended_at: null, ...row });
          else if (!ignoreDuplicates) Object.assign(old, row);
          const ids = db[name].flatMap((r) => r.session_id ?? []);
          if (new Set(ids).size < ids.length) throw new Error('one run per session');
        });
      return query;
    },
    then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
      Promise.resolve()
        .then(() => {
          const written = write?.();
          const rows = found().sort((a, b) => String(a.started_at).localeCompare(String(b.started_at)));
          return { data: write ? (written ?? null) : single ? (rows[0] ?? null) : rows, error: null, status: 200 };
        })
        .then(resolve, reject),
  };
  return query;
};

// Wednesday 16/12 to Saturday 24/04: a first week without its Monday and Tuesday, a week across New Year, a race that is not on a Sunday.
const input: PlanInput = {
  goal: 'HM', today: '2026-12-16', raceDate: '2027-04-24', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22,
  vdot: 50, consistentWeeks: '6+',
};
const RACE = input.raceDate;

/** Saves a plan as `create_plan` does: the active one is archived. */
const savePlan = (of: PlanInput) => {
  const plan = generatePlan(of);
  const rows = toPlanRows(plan);
  const id = db.plans.length + 1;
  db.plans.forEach((p) => (p.status = 'archived'));
  db.plans.push({ id, status: 'active', input: of, weeks: rows.p_weeks, peak_km: rows.p_peak_km, max_long_run_km: rows.p_max_long_run_km });
  db.planned_sessions.push(...rows.p_sessions.map((s, i) => ({ ...s, id: id * 1000 + i, plan_id: id, plans: { today: of.today } })));
  return plan;
};
const sessionId = (date: IsoDate) => db.planned_sessions.find((s) => s.plan_id === db.plans.length && s.session_date === date)?.id ?? null;

/** What Apple Health holds, and what it reports as deleted. */
let health: HealthRun[];
let deleted: string[];
const run = (uuid: string, date: IsoDate, hour: number, km: number): HealthRun => ({
  uuid, startMs: fromIsoDate(date).getTime() + hour * 3600_000, endMs: fromIsoDate(date).getTime() + hour * 3600_000 + km * 330_000,
  durationS: Math.round(km * 330), distanceM: km * 1000, avgHr: 148,
});

let listeners: ((s: AppStateStatus) => void)[];
let day: IsoDate;
let rerender: (ui: ReturnType<typeof tree>) => Promise<unknown>;
const tree = () => (
  <PlanDataProvider userId="u1">
    <HealthSyncProvider userId="u1">
      <View testID="today">
        <TodayScreen />
      </View>
      <View testID="plan">
        <PlanScreen />
      </View>
      <Params value={{ date: day }}>
        <View testID="session">
          <SessionScreen />
        </View>
      </Params>
      {health.map(({ uuid }) => (
        <Params key={uuid} value={{ id: uuid }}>
          <View testID={`run-${uuid}`}>
            <RunScreen />
          </View>
        </Params>
      ))}
    </HealthSyncProvider>
  </PlanDataProvider>
);
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(0)));
/** The evening of `date`, the four screens open on that day. */
const open = async (date: IsoDate) => {
  day = date;
  jest.setSystemTime(fromIsoDate(date).getTime() + 23 * 3600_000);
  ({ rerender } = await render(tree()));
  await settle();
};
/** Back to the front: the app syncs. */
const sync = async () => {
  await act(async () => (['background', 'active'] as const).forEach((s) => listeners.forEach((l) => l(s))));
  await settle();
  await rerender(tree());
};

const on = (id: string) => within(screen.getByTestId(id));
const spoken = (id: string, label: RegExp): string[] => on(id).queryAllByLabelText(label).map((n) => n.props.accessibilityLabel);
const runRow = (hour: number) => on('session').queryByRole('button', { name: new RegExp(`, 0?${hour}:00, `) });
const MATCHED = 'Đã ghép với bài này';
const EARLIER = 'Đã ghép với một bài tập của giáo án trước';
/** The run was picked for a session of a plan that is archived now. */
const ofEarlierPlan = (uuid: string) => {
  const id = db.run_logs.find((r) => r.health_uuid === uuid)?.session_id ?? null;
  return id !== null && db.planned_sessions.find((s) => s.id === id)?.plan_id !== db.plans.length;
};

type Told = { tied: string | null; day: string | null; week: string | null };
/** What the four screens say about the runs of `day`; it throws where two of them, or the text and VoiceOver, disagree. */
const told = (): Told => {
  const label = new RegExp(`^(Hôm nay, )?${formatDate(day)}, `);
  const [planDay] = spoken('plan', label);
  expect(spoken('today', label)).toEqual([planDay]);
  const dayKm = / đã chạy (\S+ km)$/.exec(planDay)?.[1] ?? null;
  const dayTied = planDay.includes(', đã ghép với một buổi chạy, ');
  const planRow = within(on('plan').getByLabelText(label));
  if (dayKm) {
    expect(planRow.getAllByText(dayKm).length).toBeGreaterThan(0);
    expect(within(on('today').getByLabelText(label)).getAllByText(dayKm.replace(' km', '')).length).toBeGreaterThan(0);
  }

  const [weekLabel] = spoken('plan', /^Tuần \d+, Tuần này, /);
  const spokenWeek = /Đã chạy [^()]+ km( \(\d+ phần trăm\))?/.exec(weekLabel)?.[0] ?? null;
  const shownWeek = (id: string): string[] => on(id).queryAllByText(/^Đã chạy /).map((n) => n.props.children);
  const [week = null] = shownWeek('plan');
  expect(shownWeek('today')).toEqual(shownWeek('plan'));
  expect(shownWeek('plan').map((text) => spokenText(text, i18n.t))).toEqual(spokenWeek ? [spokenWeek] : []);
  expect(spoken('today', /^Đã chạy /)).toEqual(spokenWeek ? [spokenWeek] : []);

  const ofDay = health.filter((r) => r.startMs >= fromIsoDate(day).getTime() && r.startMs < fromIsoDate(addDays(day, 1)).getTime());
  const tied = ofDay.filter(({ uuid, startMs }) => {
    const hour = new Date(startMs).getHours();
    expect(on('today').getByRole('button', { name: new RegExp(`, 0?${hour}:00, `) })).toBeOnTheScreen();
    const says = on(`run-${uuid}`).queryByText('Đã ghép với buổi chạy này') !== null;
    const row = runRow(hour);
    const earlier = ofEarlierPlan(uuid);
    expect(on(`run-${uuid}`).queryByText(EARLIER) !== null).toBe(earlier);
    const details = on('session').queryByRole('link', { name: `Xem chi tiết buổi chạy lúc ${String(hour).padStart(2, '0')}:00` });
    expect(details !== null).toBe(sessionId(day) !== null);
    if (earlier) {
      expect([says, on(`run-${uuid}`).queryByText('Chưa ghép. Mở bài tập để ghép.')]).toEqual([false, null]);
      // The session of the new plan lists it, but there is nothing to pick; on a day without a session a tap opens the run.
      expect(row === null).toBe(sessionId(day) !== null);
      if (!row) expect(on('session').getByLabelText(new RegExp(`, 0?${hour}:00, .*, ${EARLIER}$`))).toBeOnTheScreen();
      expect(on(`run-${uuid}`).getAllByRole('button')).toHaveLength(1); // "Đóng": there is no session to open
    } else if (sessionId(day) === null) {
      expect(says).toBe(false);
      expect(row).toBeOnTheScreen(); // a tap opens the run: there is nothing to choose
      expect(row?.props.accessibilityState.selected).toBeUndefined();
    } else {
      expect(on(`run-${uuid}`).queryByText('Chưa ghép. Mở bài tập để ghép.') !== null).toBe(!says);
      if (!row) throw new Error(`Run ${uuid} says it can be tied to the session of ${day}, but that session does not list it`);
      expect(row.props.accessibilityState.selected).toBe(says);
      expect(String(row.props.accessibilityLabel).endsWith(MATCHED)).toBe(says);
      expect(within(row).queryByText(new RegExp(MATCHED)) !== null).toBe(says);
    }
    return says;
  });
  expect(tied.length).toBeLessThan(2);
  expect(dayTied).toBe(tied.length === 1);
  return { tied: tied[0]?.uuid ?? null, day: dayKm, week };
};

beforeEach(() => {
  jest.useFakeTimers();
  localStorage.clear();
  db = { plans: [], planned_sessions: [], run_logs: [], profiles: [], vdot_history: [{ id: 1, vdot: 50, applied_at: '2026-12-01T00:00:00Z', results: null }] };
  health = [];
  deleted = [];
  listeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.push(listener);
    return { remove: () => void (listeners = listeners.filter((l) => l !== listener)) };
  });
  jest.mocked(storedSession).mockReturnValue({ user: { id: 'u1' } } as never);
  jest.mocked(supabase.from).mockImplementation(table as never);
  jest.mocked(readRuns).mockImplementation(async () => ({ runs: health, deleted, anchor: 'a' }));
  setConnection('u1', { planId: null, anchor: null, syncedAt: null });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

/** "Đã chạy 13/54 km (24%)": the km of the sessions of that week, without the race, are the ones in its total. */
const done = (date: IsoDate, km: number) => {
  const week = mondayWeeks(generatePlan(input)).find((w) => date >= w.start && date <= addDays(w.start, 6));
  const planned = week ?? { sessions: [] };
  return `Đã chạy ${String(km).replace('.', ',')}/${weekSessionsKm(planned)} km (${Math.round((km / sessionsKm(planned)) * 100)}%)`;
};

const EASY = '2026-12-31'; // 13 km
const QUALITY = '2027-01-01';
const REST = '2026-12-30';
/** A run of the day: its hour, its km, and the runner's stored answer. */
type Run = [id: string, hour: number, km: number, answer?: 'picked' | 'released'];
const CASES: [name: string, date: IsoDate, runs: Run[], told: Told][] = [
  ['no run', EASY, [], { tied: null, day: null, week: null }],
  ['the only run is tied by itself', EASY, [['a', 6, 13]], { tied: 'a', day: '13 km', week: done(EASY, 13) }],
  ['a very short run is not tied by itself', EASY, [['a', 6, 0.1]], { tied: null, day: '0,1 km', week: done(EASY, 0.1) }],
  ['three times the plan', EASY, [['a', 6, 39]], { tied: 'a', day: '39 km', week: done(EASY, 39) }],
  ['the only run, released', EASY, [['a', 6, 13, 'released']], { tied: null, day: '13 km', week: done(EASY, 13) }],
  ['a very short run beside the real one', EASY, [['a', 6, 13], ['b', 18, 0.2]], { tied: 'a', day: '13,2 km', week: done(EASY, 13.2) }],
  ['two runs, no answer', EASY, [['a', 6, 13], ['b', 18, 3]], { tied: null, day: '16 km', week: done(EASY, 16) }],
  ['two runs, one picked', EASY, [['a', 6, 13], ['b', 18, 3, 'picked']], { tied: 'b', day: '16 km', week: done(EASY, 16) }],
  ['two runs, one released', EASY, [['a', 6, 13, 'released'], ['b', 18, 3]], { tied: null, day: '16 km', week: done(EASY, 16) }],
  ['three runs, all released', QUALITY, [['a', 6, 2, 'released'], ['b', 7, 8.6, 'released'], ['c', 9, 2, 'released']], { tied: null, day: '12,6 km', week: done(QUALITY, 12.6) }],
  ['three runs, the middle one picked', QUALITY, [['a', 6, 2], ['b', 7, 8.6, 'picked'], ['c', 9, 2]], { tied: 'b', day: '12,6 km', week: done(QUALITY, 12.6) }],
  ['a rest day adds its runs up', REST, [['a', 6, 5], ['b', 18, 3.4, 'released']], { tied: null, day: '8,4 km', week: done(REST, 8.4) }],
  ["the plan's first day, in a week that began before it", input.today, [['a', 6, 8.5]], { tied: 'a', day: '8,5 km', week: done(input.today, 8.5) }],
  ['the day before the race', addDays(RACE, -1), [['a', 6, 5.5]], { tied: 'a', day: '5,5 km', week: done(RACE, 5.5) }],
  ['the race alone is not in the week km', RACE, [['a', 6, 21.3]], { tied: 'a', day: '21,3 km', week: null }],
  ['race day, no answer: one of them may be the race', RACE, [['a', 5, 2], ['b', 6, 21.3], ['c', 9, 2]], { tied: null, day: '25,3 km', week: null }],
  ['race day, the race released: it is still not in the week km', RACE, [['a', 5, 2], ['b', 6, 21.3, 'released'], ['c', 9, 2]], { tied: null, day: '25,3 km', week: null }],
  ['race day, the race picked: the others count', RACE, [['a', 5, 2], ['b', 6, 21.3, 'picked'], ['c', 9, 2]], { tied: 'b', day: '25,3 km', week: done(RACE, 4) }],
];

describe('one day on Today, Plan, Session and Run', () => {
  it.each(CASES)('%s (%s)', async (_name, date, runs, expected) => {
    savePlan(input);
    health = runs.map(([id, hour, km]) => run(id, date, hour, km));
    db.run_logs = runs.map(([id, hour, km, answer]) => ({
      health_uuid: id, started_at: new Date(run(id, date, hour, km).startMs).toISOString(), run_date: date, distance_m: km * 1000, duration_s: Math.round(km * 330),
      ended_at: null, avg_hr: 148, session_id: answer === 'picked' ? sessionId(date) : null, free_run: answer === 'released',
    }));
    await open(date);
    expect(told()).toEqual(expected);
  });
});

describe('when something changes', () => {
  const tap = async (hour: number) => {
    const row = runRow(hour);
    if (!row) throw new Error(`no run at ${hour}:00 in the session`);
    await fireEvent.press(row);
    await settle();
  };

  it('a second run opens the choice again; the pick stays; when the picked run is deleted, the one left is tied', async () => {
    savePlan(input);
    health = [run('a', EASY, 6, 13)];
    await open(EASY);
    expect(told()).toEqual({ tied: 'a', day: '13 km', week: done(EASY, 13) });

    health = [...health, run('b', EASY, 18, 3)];
    await sync();
    expect(told()).toEqual({ tied: null, day: '16 km', week: done(EASY, 16) });

    await tap(6);
    expect(told()).toEqual({ tied: 'a', day: '16 km', week: done(EASY, 16) });
    await sync();
    expect(told()).toEqual({ tied: 'a', day: '16 km', week: done(EASY, 16) });

    health = [run('b', EASY, 18, 3)];
    deleted = ['a'];
    await sync();
    expect(told()).toEqual({ tied: 'b', day: '3 km', week: done(EASY, 3) });
  });

  it('a new plan made after the run of this morning: the run belongs to the session of the new plan', async () => {
    const day0 = '2026-12-20'; // a session in both plans
    savePlan(input);
    health = [run('a', day0, 6, 15)];
    await open(day0);
    expect(told().tied).toBe('a');
    savePlan({ ...input, today: day0 });
    await sync(); // finds nothing new
    await screen.unmount();
    await open(day0); // the app reads the new plan
    expect(told()).toMatchObject({ tied: 'a', day: '15 km' });
  });

  // The run stays with the archived plan (spec 7.2).
  it('a run picked before a new plan is made: the new session lists it, but does not offer it', async () => {
    const day0 = '2026-12-20';
    savePlan(input);
    health = [run('a', day0, 6, 15)];
    await open(day0);
    await tap(6); // released
    await tap(6); // picked: now it is stored
    expect(told()).toEqual({ tied: 'a', day: '15 km', week: done(day0, 15) });
    savePlan({ ...input, today: day0 });
    await screen.unmount();
    await open(day0);
    // The week counts it, but no session of the new plan has it.
    expect(told()).toMatchObject({ tied: null, day: '15 km', week: expect.stringMatching(/^Đã chạy 15\//) });
  });

  it('a much longer copy of the picked run arrives: one run, still picked (A107)', async () => {
    savePlan(input);
    health = [run('a', EASY, 6, 3), run('b', EASY, 18, 5)];
    await open(EASY);
    await tap(6);
    expect(told()).toEqual({ tied: 'a', day: '8 km', week: done(EASY, 8) });
    const both = health;
    health = [...both, run('long', EASY, 6, 13)];
    await sync();
    health = [both[1], health[2]]; // the short copy is in Apple Health, but not in the app
    await rerender(tree());
    expect(told()).toEqual({ tied: 'long', day: '18 km', week: done(EASY, 18) });
  });

  // Review Focus 5: the plan of Wednesday 30/12 begins in the middle of a week of the old one.
  it('a new plan made in the middle of a week: the runs of Monday and Tuesday are still there and count (B48)', async () => {
    const [MONDAY, TODAY] = ['2026-12-28', '2026-12-30'];
    savePlan(input);
    health = [run('a', MONDAY, 6, 10), run('b', addDays(MONDAY, 1), 6, 6)];
    await open(MONDAY);
    if (sessionId(MONDAY) !== null) {
      await tap(6);
      await tap(6); // stored for the old plan's session
    }
    await screen.unmount();
    const plan = savePlan({ ...input, today: TODAY });
    await open(TODAY);
    const required = { sessions: mondayWeeks(plan)[0].sessions };
    const week = `Đã chạy 16/${weekSessionsKm(required)} km (${Math.round((16 / sessionsKm(required)) * 100)}%)`;
    expect(told()).toEqual({ tied: null, day: null, week });
    expect(spoken('plan', new RegExp(`^${formatDate(MONDAY)}, `))).toEqual([`${formatDate(MONDAY)}, Ngoài giáo án, đã chạy 10 km`]);
    expect(on('plan').getByRole('button', { name: new RegExp(`^${formatDate(MONDAY)}, `) })).toBeOnTheScreen();
    day = MONDAY;
    await rerender(tree());
    expect(runRow(6)).toBeOnTheScreen(); // its session screen lists the run, whatever plan had it
    expect(on('run-a').getByText('10 km')).toBeOnTheScreen();
  });

  it('a new plan made on the day of the race: the race stays out of the week km (B44)', async () => {
    savePlan(input);
    health = [run('a', RACE, 6, 21.3), run('b', RACE, 9, 2)];
    await open(RACE);
    await tap(6);
    expect(told().week).toBe(done(RACE, 2));
    await screen.unmount();
    savePlan({ ...input, today: RACE, raceDate: addDays(RACE, 140) });
    await open(RACE);
    expect(told()).toMatchObject({ day: '23,3 km', week: expect.stringMatching(/^Đã chạy 2(\/| km)/) });
  });

  it('a new plan made on the day of the race, before the runner picked: its only run can be picked for the new session', async () => {
    savePlan(input);
    health = [run('a', RACE, 6, 21.3)];
    await open(RACE);
    await screen.unmount();
    savePlan({ ...input, today: RACE, raceDate: addDays(RACE, 140), runsPerWeek: 7 });
    await open(RACE);
    expect(sessionId(RACE)).not.toBeNull();
    expect(on('run-a').getByText(EARLIER)).toBeOnTheScreen();
    const row = runRow(6);
    expect(row).toHaveAccessibleName(new RegExp(`, ${EARLIER}$`));
    expect(row?.props.accessibilityState).toEqual({ selected: false, disabled: false });
    expect(on('session').getByRole('link', { name: 'Xem chi tiết buổi chạy lúc 06:00' })).toBeOnTheScreen();
    await tap(6);
    expect(told()).toMatchObject({ tied: 'a', day: '21,3 km', week: expect.stringMatching(/^Đã chạy 21,3(\/| km)/) });
  });
});
