import { generatePlan, planDays, type PlanInput, type RunLog } from '@paceplan/core';
import { act, render } from '@testing-library/react-native';
import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { storedSession } from '@/auth/supabase';
import { fromIsoDate } from '@/i18n/isoDate';
import { track } from '@/monitoring/analytics';
import { reportFailure } from '@/monitoring/errors';

import { deviceId, type HealthRun } from '../../../modules/health-runs';
import { HealthSyncProvider, useHealthSync } from '../HealthSyncProvider';
import { isAvailable, readRuns, requestAccess, toSyncedRuns } from '../health';
import { getConnection, setConnection } from '../healthConnection';
import { loadPlanData, type PlanData } from '../planApi';
import { PlanDataProvider, usePlanData } from '../PlanDataProvider';
import { addRuns, deleteRuns, loadRuns, moveAnswers } from '../runsApi';
import { planData } from '../testData';
import { CUTS, fakeSync } from '../testHealth';

jest.mock('../health', () => ({ ...jest.requireActual('../health'), readRuns: jest.fn(), requestAccess: jest.fn() }));
jest.mock('../runsApi', () => ({ loadRuns: jest.fn(), addRuns: jest.fn(), deleteRuns: jest.fn(), moveAnswers: jest.fn() }));
jest.mock('../planApi', () => ({ loadPlanData: jest.fn() }));
jest.mock('@/monitoring/errors', () => ({ reportFailure: jest.fn() }));
jest.mock('@/monitoring/analytics', () => ({ track: jest.fn() }));

const read = jest.mocked(readRuns);
const loadPlan = jest.mocked(loadPlanData);
const add = jest.mocked(addRuns);

type Read = Awaited<ReturnType<typeof readRuns>>;
const NOTHING: Read = { runs: [], deleted: [], anchor: 'a2' };
const ON = { planId: 1, anchor: 'a1', syncedAt: '2027-01-05T00:00:00.000Z', version: 1 };
const OFF = { connection: 'none', syncing: false, error: null, syncedAt: null };

const input: PlanInput = {
  goal: 'HM', today: '2027-01-04', raceDate: '2027-05-09', goalTimeS: 6300, runsPerWeek: 4, longRunDay: 6,
  currentKmPerWeek: 40, longestRunKm: 15, vdot: 50,
};
const plan = generatePlan(input);
const start = fromIsoDate(planDays(plan).first).getTime();
const RUN: HealthRun = { uuid: 'A', startMs: start + 6 * 3600_000, endMs: start + 6 * 3600_000 + 3000_000, durationS: 3000, distanceM: 10000, avgHr: 150 };
const withPlan = (id = 1): { ok: true; data: PlanData } => ({ ok: true, data: planData({ active: { id, input, plan, sessionIds: {} } }) });

let health: ReturnType<typeof useHealthSync>;
let planState: ReturnType<typeof usePlanData>;
function Probe() {
  const sync = useHealthSync();
  const plans = usePlanData();
  useEffect(() => {
    health = sync;
    planState = plans;
  });
  return null;
}
const tree = (userId: string | null) => (
  <PlanDataProvider userId={userId}>
    <HealthSyncProvider userId={userId}>
      <Probe />
    </HealthSyncProvider>
  </PlanDataProvider>
);
const signedInAs = (userId: string | null) => jest.mocked(storedSession).mockReturnValue((userId && { user: { id: userId } }) as never);
const open = (userId: string | null) => {
  signedInAs(userId);
  return render(tree(userId));
};
const switchTo = (view: Awaited<ReturnType<typeof render>>, userId: string | null) => {
  signedInAs(userId);
  return view.rerender(tree(userId));
};

let listeners: ((s: AppStateStatus) => void)[] = [];
const appState = (...states: AppStateStatus[]) => act(async () => states.forEach((s) => listeners.forEach((l) => l(s))));
const returnToFront = () => appState('inactive', 'background', 'inactive', 'active');

/** Holds a mocked call open until the returned function ends it. */
function hold<T>(mock: { mockReturnValueOnce: (p: Promise<T>) => unknown }) {
  let finish!: (v: T) => void;
  mock.mockReturnValueOnce(new Promise<T>((r) => (finish = r)));
  return (v: T) => act(async () => finish(v));
}

beforeEach(() => {
  jest.resetAllMocks();
  localStorage.clear();
  jest.mocked(deviceId).mockReturnValue('phone-1');
  listeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, listener: (s: AppStateStatus) => void) => {
    listeners.push(listener);
    return { remove: () => (listeners = listeners.filter((l) => l !== listener)) };
  }) as never);
  loadPlan.mockResolvedValue(withPlan());
  jest.mocked(isAvailable).mockReturnValue(true);
  read.mockResolvedValue(NOTHING);
  jest.mocked(requestAccess).mockResolvedValue(undefined);
  jest.mocked(loadRuns).mockResolvedValue({ ok: true, runs: [] });
  add.mockResolvedValue({ ok: true });
});

describe('not connected', () => {
  it('reads nothing when the app opens or returns to the front, nor on request', async () => {
    await open('a');
    await returnToFront();
    await act(() => health.syncNow());
    expect(read).not.toHaveBeenCalled();
    expect(health).toMatchObject({ ...OFF, available: true });
  });

  it('"later" is remembered, and reads nothing', async () => {
    const view = await open('a');
    await act(async () => health.later());
    await returnToFront();
    expect(health.connection).toBe('later');
    expect(read).not.toHaveBeenCalled();
    await view.unmount();
    await open('a');
    expect(health.connection).toBe('later');
  });

  it('a second account is not connected because the first one is (Review Focus 5)', async () => {
    setConnection('a', ON);
    const view = await open('a');
    expect(health.connection).toBe('on');
    read.mockClear();
    await switchTo(view, 'b');
    await returnToFront();
    expect(health).toMatchObject(OFF);
    expect(read).not.toHaveBeenCalled();
    await switchTo(view, 'a');
    expect(health.connection).toBe('on');
  });
});

describe('connected, with a plan', () => {
  beforeEach(() => setConnection('a', ON));

  it('syncs once when the plan is ready, and once per return to the front', async () => {
    const ready = hold(loadPlan);
    await open('a');
    expect(read).not.toHaveBeenCalled();
    await ready(withPlan());
    expect(read.mock.calls).toEqual([[start, 'a1']]);
    expect(health).toMatchObject({ connection: 'on', syncing: false, error: null, syncedAt: expect.any(String) });
    expect(health.syncedAt).not.toBe(ON.syncedAt);
    await returnToFront();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('coming back from Control Center (only inactive) is no return to the front', async () => {
    await open('a');
    await appState('inactive', 'active');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('returns to the front during a sync: one more sync when it ends, however many there were (A33)', async () => {
    const finish = hold(read);
    await open('a');
    await returnToFront();
    await returnToFront();
    expect(read).toHaveBeenCalledTimes(1);
    expect(health.syncing).toBe(true);
    const finishSecond = hold(read);
    await finish(NOTHING);
    expect(read.mock.calls).toEqual([[start, 'a1'], [start, 'a1']]);
    expect(health.syncing).toBe(true);
    await finishSecond(NOTHING);
    expect(read).toHaveBeenCalledTimes(2);
    expect(health.syncing).toBe(false);
  });

  const LOCKED = () => Object.assign(new Error('locked'), { code: 'ERR_HEALTH_LOCKED' });

  it('back in front while a sync that the lock cut still runs: the next one follows by itself (A33)', async () => {
    const finish = hold(read);
    await open('a');
    await returnToFront();
    await finish(Promise.reject(LOCKED()) as never);
    expect(read).toHaveBeenCalledTimes(2);
    expect(health).toMatchObject({ syncing: false, error: null });
    expect(health.syncedAt).not.toBe(ON.syncedAt);
  });

  it('back in front while a sync without a network still runs: the next one follows by itself (A33)', async () => {
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] }).mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    const finish = hold(add);
    await open('a');
    await returnToFront();
    await finish({ ok: false, error: 'network' });
    expect(add).toHaveBeenCalledTimes(2);
    expect(health).toMatchObject({ syncing: false, error: null });
  });

  it('"sync now" cut by a lock: the next sync still reads everything, the one after it does not (A33)', async () => {
    await open('a');
    read.mockRejectedValueOnce(LOCKED());
    await act(() => health.syncNow());
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    await returnToFront();
    await returnToFront();
    expect(read.mock.calls).toEqual([[start, 'a1'], [start, null], [start, null], [start, 'a1'], [start, 'a2']]);
  });

  it('"sync now" during a sync, then a new plan: the sync that follows is for the new plan (A76)', async () => {
    const finish = hold(read);
    await open('a');
    await act(async () => void health.syncNow());
    const later = generatePlan({ ...input, today: '2027-01-11' });
    loadPlan.mockResolvedValue({ ok: true, data: planData({ active: { id: 2, input, plan: later, sessionIds: {} } }) });
    await act(() => planState.reload());
    await finish(NOTHING);
    expect(read.mock.calls).toEqual([[start, 'a1'], [fromIsoDate(planDays(later).first).getTime(), null]]);
    expect(getConnection('a')).toMatchObject({ planId: 2 });
    expect(health.syncing).toBe(false);
  });

  it('says when a read of everything found no run, until one is found (A80)', async () => {
    await open('a');
    expect(health.empty).toBe(false); // it only read what changed
    await act(() => health.syncNow());
    expect(health.empty).toBe(true);
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    await returnToFront();
    expect(health.empty).toBe(false);
  });

  it('"sync now" reads everything again; the automatic syncs use the anchor', async () => {
    await open('a');
    await act(() => health.syncNow());
    expect(read.mock.calls).toEqual([[start, 'a1'], [start, null], [start, 'a1']]); // the last one for the deletions
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    await act(() => health.syncNow());
    await returnToFront();
    expect(read.mock.calls.slice(3)).toEqual([[start, null], [start, 'a1'], [start, 'a2']]);
  });

  it('"sync now" during an automatic sync: the full read follows it, once', async () => {
    const finish = hold(read);
    await open('a');
    const finishFull = hold(read);
    await act(async () => void health.syncNow());
    await act(async () => void health.syncNow());
    expect(read).toHaveBeenCalledTimes(1);
    await finish(NOTHING);
    expect(read.mock.calls).toEqual([[start, 'a1'], [start, null]]);
    expect(health.syncing).toBe(true);
    await finishFull(NOTHING);
    expect(health.syncing).toBe(false);
    expect(read.mock.calls.slice(2)).toEqual([[start, 'a1']]);
  });

  it.each(CUTS)('"sync now" cut at $at (applied: $applied), then tapped again: the rewritten run is stored once, with its answer', async (cut) => {
    const fake = fakeSync();
    read.mockImplementation(fake.readRuns);
    jest.mocked(loadRuns).mockImplementation(fake.loadRuns);
    jest.mocked(moveAnswers).mockImplementation(fake.moveAnswers);
    add.mockImplementation(fake.addRuns);
    jest.mocked(deleteRuns).mockImplementation(fake.deleteRuns);
    setConnection('a', { planId: null, anchor: null, syncedAt: null });
    fake.save(RUN);
    await open('a');
    fake.rows.set('a', { ...(fake.rows.get('a') as RunLog), sessionId: 5 });
    fake.remove(RUN);
    fake.save({ ...RUN, uuid: 'B' });
    fake.state.cut = cut;
    await act(() => health.syncNow());
    expect(health.error).toBe('network');
    await act(() => health.syncNow());
    expect(health.error).toBeNull();
    expect([...fake.rows.values()]).toEqual([expect.objectContaining({ uuid: 'b', sessionId: 5 })]);
  });

  it('"sync now", then the account changes: no full read follows for the next account', async () => {
    setConnection('b', { ...ON, anchor: 'b1' });
    const finish = hold(read);
    const view = await open('a');
    await act(async () => void health.syncNow());
    await switchTo(view, 'b');
    await finish(NOTHING);
    expect(read.mock.calls).toEqual([[start, 'a1'], [start, 'b1']]);
  });

  it('new runs reload the plan data once and count once, and the reload starts no other sync', async () => {
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    await open('a');
    expect(loadPlan).toHaveBeenCalledTimes(2);
    expect(jest.mocked(track).mock.calls).toEqual([['health_synced']]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('is still syncing until the new runs are on screen', async () => {
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    loadPlan.mockResolvedValueOnce(withPlan());
    const reloaded = hold(loadPlan);
    await open('a');
    expect(health.syncing).toBe(true);
    await reloaded(withPlan());
    expect(health.syncing).toBe(false);
  });

  it('a sync that starts during that reload keeps its own syncing state', async () => {
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    loadPlan.mockResolvedValueOnce(withPlan());
    const reloaded = hold(loadPlan);
    await open('a');
    const finish = hold(read);
    await returnToFront();
    await reloaded(withPlan());
    expect(health.syncing).toBe(true);
    await finish(NOTHING);
    expect(health.syncing).toBe(false);
  });

  it('nothing new: no reload and no event', async () => {
    await open('a');
    expect(loadPlan).toHaveBeenCalledTimes(1);
    expect(track).not.toHaveBeenCalled();
  });

  it('a failure is shown and cleared by the next sync, which reloads: the lost answer may hide stored runs', async () => {
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    add.mockResolvedValueOnce({ ok: false, error: 'network' });
    await open('a');
    expect(health).toMatchObject({ connection: 'on', syncing: false, error: 'network', syncedAt: ON.syncedAt });
    expect(loadPlan).toHaveBeenCalledTimes(1);
    await act(() => health.syncNow());
    expect(health.error).toBeNull();
    expect(loadPlan).toHaveBeenCalledTimes(2);
    expect(track).not.toHaveBeenCalled();
  });

  it('a locked phone shows no error, and the next return to the front tries again', async () => {
    read.mockRejectedValueOnce(Object.assign(new Error('locked'), { code: 'ERR_HEALTH_LOCKED' }));
    await open('a');
    expect(health).toMatchObject({ syncing: false, error: null, syncedAt: ON.syncedAt });
    await returnToFront();
    expect(read).toHaveBeenCalledTimes(2);
    expect(health.syncedAt).not.toBe(ON.syncedAt);
  });

  const failOnce = () => {
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    add.mockResolvedValueOnce({ ok: false, error: 'network' });
  };

  it('failed, locked, then good: the plan data reloads once', async () => {
    failOnce();
    await open('a');
    read.mockRejectedValueOnce(Object.assign(new Error('locked'), { code: 'ERR_HEALTH_LOCKED' }));
    await returnToFront();
    expect(loadPlan).toHaveBeenCalledTimes(1);
    await returnToFront();
    expect(loadPlan).toHaveBeenCalledTimes(2);
    await returnToFront();
    expect(loadPlan).toHaveBeenCalledTimes(2);
  });

  it('failed, stopped, connected again, then good: the plan data reloads once', async () => {
    failOnce();
    await open('a');
    await act(async () => health.stop());
    await act(() => health.connect());
    expect(read).toHaveBeenCalledTimes(2);
    expect(loadPlan).toHaveBeenCalledTimes(2);
  });

  it('a failure of the previous account does not reload the next one', async () => {
    setConnection('b', ON);
    failOnce();
    const view = await open('a');
    await switchTo(view, 'b');
    expect(read).toHaveBeenCalledTimes(2);
    expect(loadPlan).toHaveBeenCalledTimes(2); // one per account
  });

  it('a slow reload that ends after a newer sync failed leaves the newer error, and the next good sync reloads', async () => {
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    loadPlan.mockResolvedValueOnce(withPlan());
    const reloaded = hold(loadPlan);
    await open('a');
    failOnce();
    await returnToFront();
    expect(health.error).toBe('network');
    await reloaded(withPlan());
    expect(health).toMatchObject({ syncing: false, error: 'network' });
    await returnToFront();
    expect(health.error).toBeNull();
    expect(loadPlan).toHaveBeenCalledTimes(3);
  });

  it('a sync stores a run and the reload fails: "sync now" shows it, and then nothing reloads any more', async () => {
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    loadPlan.mockResolvedValueOnce(withPlan()).mockResolvedValueOnce({ ok: false, error: 'network' });
    await open('a');
    expect(add).toHaveBeenCalledTimes(1);
    expect(planState.data?.runs).toEqual([]);
    const shown = withPlan();
    shown.data.runs = toSyncedRuns([RUN]).map((r) => ({ ...r, sessionId: null, freeRun: false }));
    loadPlan.mockResolvedValue(shown);
    await act(() => health.syncNow());
    expect(planState.data?.runs).toEqual(shown.data.runs);
    await returnToFront();
    expect(loadPlan).toHaveBeenCalledTimes(3);
  });

  it('a reload that fails after the account changed does not reload the next account', async () => {
    setConnection('b', ON);
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    loadPlan.mockResolvedValueOnce(withPlan());
    const reloaded = hold(loadPlan);
    const view = await open('a');
    await switchTo(view, 'b');
    await reloaded({ ok: false, error: 'network' });
    await returnToFront();
    expect(loadPlan).toHaveBeenCalledTimes(3); // the first load and the reload of a, the first load of b
  });

  it('a sync that throws is a failure reported by code only, and the next trigger syncs again', async () => {
    const write = jest.spyOn(localStorage, 'setItem').mockImplementationOnce(() => {
      throw new Error('disk full at 10000 m');
    });
    await open('a');
    write.mockRestore();
    expect(health).toMatchObject({ connection: 'on', syncing: false, error: 'failed' });
    expect(jest.mocked(reportFailure).mock.calls).toEqual([['health', { code: 'ERR_SYNC' }]]);
    await returnToFront();
    expect(read).toHaveBeenCalledTimes(2);
    expect(health).toMatchObject({ syncing: false, error: null });
  });

  it('a new plan is synced too, after the sync of the old one has ended', async () => {
    const finish = hold(read);
    await open('a');
    loadPlan.mockResolvedValue(withPlan(2));
    await act(() => planState.reload());
    expect(read).toHaveBeenCalledTimes(1);
    await finish(NOTHING);
    expect(read.mock.calls).toEqual([[start, 'a1'], [start, null]]);
    expect(getConnection('a')).toMatchObject({ planId: 2 });
    expect(health.syncing).toBe(false);
  });

  it('after unmount it listens to nothing, and a sync that waited does not start', async () => {
    const finish = hold(read);
    const view = await open('a');
    loadPlan.mockResolvedValue(withPlan(2));
    await act(() => planState.reload());
    await view.unmount();
    await finish(NOTHING);
    expect(listeners).toEqual([]);
    expect(read).toHaveBeenCalledTimes(1);
  });
});

describe('connect', () => {
  it('asks for access, stores the connection, then syncs', async () => {
    const allow = hold(jest.mocked(requestAccess));
    await open('a');
    await act(async () => void health.connect());
    expect(getConnection('a')).toBeNull();
    expect(read).not.toHaveBeenCalled();
    await allow(undefined);
    expect(read.mock.calls).toEqual([[start, null]]);
    expect(health.connection).toBe('on');
    expect(getConnection('a')).toEqual({ planId: 1, anchor: null, syncedAt: health.syncedAt, version: 1, empty: true });
  });

  it('without a plan it only connects; the sync starts once a plan exists', async () => {
    loadPlan.mockResolvedValueOnce({ ok: true, data: planData() });
    await open('a');
    await act(() => health.connect());
    await returnToFront();
    expect(health).toMatchObject({ connection: 'on', syncing: false, syncedAt: null });
    expect(read).not.toHaveBeenCalled();
    await act(() => planState.reload());
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('a refused request stores nothing and is reported once', async () => {
    jest.mocked(requestAccess).mockRejectedValueOnce(new Error('native'));
    await open('a');
    await act(() => health.connect());
    expect(health).toMatchObject({ ...OFF, error: 'failed' });
    expect(getConnection('a')).toBeNull();
    expect(jest.mocked(reportFailure).mock.calls).toEqual([['health', { code: 'ERR_HEALTH' }]]);
    await act(() => health.connect());
    expect(health).toMatchObject({ connection: 'on', error: null });
  });

  it('without a device id it says that connecting failed: nothing is asked, stored or read', async () => {
    jest.mocked(deviceId).mockReturnValue(null);
    await open('a');
    await act(() => health.connect());
    await returnToFront();
    expect(health).toMatchObject({ ...OFF, error: 'failed' });
    expect(requestAccess).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    jest.mocked(deviceId).mockReturnValue('phone-1');
    expect(getConnection('a')).toBeNull();
  });

  it('once the device id is back, a tap uses the stored connection again', async () => {
    setConnection('a', ON);
    jest.mocked(deviceId).mockReturnValue(null);
    await open('a');
    await act(() => health.connect());
    expect(health).toMatchObject({ ...OFF, error: 'failed' });
    expect(read).not.toHaveBeenCalled();
    jest.mocked(deviceId).mockReturnValue('phone-1');
    await act(() => health.connect());
    expect(health).toMatchObject({ connection: 'on', error: null });
    expect(read.mock.calls).toEqual([[start, 'a1']]);
  });

  it('a second tap that ends after the first sync keeps what that sync stored', async () => {
    await open('a');
    const second = hold(jest.mocked(requestAccess));
    await act(async () => void health.connect());
    await act(() => health.connect());
    const after = getConnection('a');
    await second(undefined);
    expect(getConnection('a')).toEqual(after);
    expect(health.syncedAt).not.toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  });
});

it.each([
  ['given', () => Promise.resolve()],
  ['failed', () => Promise.reject(new Error('native'))],
])('access %s after the account changed does nothing to the next account', async (_, answer) => {
  const finish = hold(jest.mocked(requestAccess));
  const view = await open('a');
  await act(async () => void health.connect());
  await switchTo(view, 'b');
  await finish(answer() as never);
  expect(health).toMatchObject(OFF);
  expect(getConnection('b')).toBeNull();
  expect(read).not.toHaveBeenCalled();
});

describe('stop', () => {
  beforeEach(() => setConnection('a', ON));

  it('during a read: nothing is uploaded and it stays off (Review Focus 5)', async () => {
    const finish = hold(read);
    await open('a');
    expect(health.syncing).toBe(true);
    await act(async () => health.stop());
    expect(health).toMatchObject(OFF);
    await finish({ ...NOTHING, runs: [RUN] });
    await returnToFront();
    expect(add).not.toHaveBeenCalled();
    expect(health).toMatchObject(OFF);
    expect(getConnection('a')).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('during an upload that then fails: it stays off and shows no error', async () => {
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    const finish = hold(add);
    await open('a');
    await act(async () => health.stop());
    await finish({ ok: false, error: 'network' });
    expect(health).toMatchObject(OFF);
    expect(getConnection('a')).toBeNull();
  });

  it('connecting again while the stopped sync still reads gives a sync of its own', async () => {
    const finish = hold(read);
    await open('a');
    await act(async () => health.stop());
    await act(() => health.connect());
    expect(read).toHaveBeenCalledTimes(1);
    await finish(NOTHING);
    expect(read).toHaveBeenCalledTimes(2);
    expect(health).toMatchObject({ connection: 'on', syncing: false, syncedAt: expect.any(String) });
  });
});

describe('the account changes during a sync', () => {
  beforeEach(() => setConnection('a', ON));

  it("the next account sees neither its error, its syncing state nor its reload", async () => {
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    const finish = hold(add);
    const view = await open('a');
    expect(health.syncing).toBe(true);
    await switchTo(view, 'b');
    expect(health).toMatchObject(OFF);
    expect(loadPlan).toHaveBeenCalledTimes(2); // one per account
    await finish({ ok: false, error: 'network' });
    expect(health).toMatchObject(OFF);
    expect(loadPlan).toHaveBeenCalledTimes(2);
  });

  it('a sync that stored runs neither reloads nor counts for the next account', async () => {
    read.mockResolvedValueOnce({ ...NOTHING, runs: [RUN] });
    const finish = hold(add);
    const view = await open('a');
    await switchTo(view, 'b');
    await finish({ ok: true });
    expect(loadPlan).toHaveBeenCalledTimes(2);
    expect(track).not.toHaveBeenCalled();
  });

  it('a connected next account syncs at once, and the late end of the first changes nothing for it', async () => {
    setConnection('b', { ...ON, anchor: 'b1' });
    const finishA = hold(read);
    const view = await open('a');
    const finishB = hold(read);
    await switchTo(view, 'b');
    expect(read).toHaveBeenLastCalledWith(start, 'b1');
    await finishA(NOTHING);
    expect(health.syncing).toBe(true);
    await finishB(NOTHING);
    expect(health).toMatchObject({ connection: 'on', syncing: false, error: null });
    expect(getConnection('a')).toEqual(ON);
  });

  it('the same account signing in again syncs again, without the old syncing state', async () => {
    const finish = hold(read);
    const view = await open('a');
    await switchTo(view, null);
    expect(health).toMatchObject(OFF);
    await switchTo(view, 'a');
    expect(read).toHaveBeenCalledTimes(2);
    expect(health.syncing).toBe(false);
    await finish(NOTHING);
    expect(health).toMatchObject({ connection: 'on', syncing: false, error: null });
  });
});
