import type { RunLog } from '@paceplan/core';

import { storedSession } from '@/auth/supabase';
import { reportFailure } from '@/monitoring/errors';

import { deviceId, type HealthRun } from '../../../modules/health-runs';
import { readRuns } from '../health';
import { getConnection, setConnection } from '../healthConnection';
import { syncHealth } from '../healthSync';
import { addRuns, deleteRuns, fillHeartRates, loadRuns } from '../runsApi';

jest.mock('../health', () => ({ ...jest.requireActual('../health'), readRuns: jest.fn() }));
jest.mock('../runsApi', () => ({ loadRuns: jest.fn(), addRuns: jest.fn(), deleteRuns: jest.fn(), fillHeartRates: jest.fn() }));
jest.mock('@/monitoring/errors', () => ({ reportFailure: jest.fn() }));

const read = jest.mocked(readRuns);
const load = jest.mocked(loadRuns);
const add = jest.mocked(addRuns);
const remove = jest.mocked(deleteRuns);
const fill = jest.mocked(fillHeartRates);

const PLAN = { id: 7, first: '2027-01-04', last: '2027-03-14' };
const ON = { planId: 7, anchor: 'a1', syncedAt: '2027-01-05T00:00:00.000Z' };
const NOW = '2027-01-10T03:00:00.000Z';

const run = (uuid: string, day: number, over: Partial<HealthRun> = {}): HealthRun => ({
  uuid, startMs: new Date(2027, 0, day, 6).getTime(), durationS: 3000, distanceM: 10000, avgHr: 150, ...over,
});
const stored = (uuid: string, day: number): RunLog => ({
  uuid, startedAt: new Date(2027, 0, day, 6).toISOString(), date: `2027-01-0${day}`, distanceM: 10000, durationS: 3000, endedAt: null, avgHr: 150, sessionId: null, freeRun: false,
});
const reads = (runs: HealthRun[], deleted: string[] = [], anchor = 'a2') => read.mockResolvedValueOnce({ runs, deleted, anchor });
const signedInAs = (id: string | null) => jest.mocked(storedSession).mockReturnValue((id && { user: { id } }) as never);
const addedIds = () => add.mock.calls.map(([user, runs]) => [user, runs.map((r) => r.uuid)]);
const nativeError = (code: string) => Object.assign(new Error('native'), { code });

/** Holds a mocked call open until the returned function ends it. */
function hold<T>(mock: { mockReturnValueOnce: (p: Promise<T>) => unknown }) {
  let finish!: (v: T) => void;
  mock.mockReturnValueOnce(new Promise<T>((r) => (finish = r)));
  return finish;
}
const settle = () => new Promise<void>((r) => setImmediate(r));

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers({ now: new Date(NOW), doNotFake: ['setImmediate'] });
  localStorage.clear();
  jest.mocked(deviceId).mockReturnValue('phone-1');
  signedInAs('u1');
  setConnection('u1', ON);
  load.mockResolvedValue({ ok: true, runs: [] });
  add.mockResolvedValue({ ok: true });
  remove.mockResolvedValue({ ok: true });
  fill.mockResolvedValue({ ok: true });
});
afterEach(() => jest.useRealTimers());

describe('what is read', () => {
  it("reads from local midnight of the plan's first day, with the stored anchor", async () => {
    reads([]);
    await syncHealth('u1', PLAN);
    expect(read).toHaveBeenCalledWith(new Date(2027, 0, 4).getTime(), 'a1');
  });

  it('for another plan it reads everything again: the old plan may have skipped a run', async () => {
    setConnection('u1', { ...ON, planId: 6 });
    reads([]);
    await syncHealth('u1', PLAN);
    expect(read).toHaveBeenCalledWith(expect.any(Number), null);
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: null, syncedAt: NOW });
  });

  it('a full read ignores the stored anchor, and stores the new one', async () => {
    reads([run('A', 5)]);
    expect(await syncHealth('u1', PLAN, true)).toEqual({ ok: true, changed: true });
    expect(read).toHaveBeenCalledWith(new Date(2027, 0, 4).getTime(), null);
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a2', syncedAt: NOW });
  });

  it.each([null, 'later' as const])('not connected (%s): reads nothing', async (connection) => {
    setConnection('u1', connection);
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: false });
    expect(read).not.toHaveBeenCalled();
    expect(getConnection('u1')).toBe(connection);
  });
});

describe('what is stored', () => {
  it('stores new runs, and drops those after the last day of the plan', async () => {
    reads([run('A', 5), run('B', 6, { startMs: new Date(2027, 2, 14, 6).getTime() }), run('C', 6, { startMs: new Date(2027, 2, 15, 6).getTime() })]);
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: true });
    expect(load).toHaveBeenCalledWith('2027-01-04');
    expect(addedIds()).toEqual([['u1', ['a', 'b']]]);
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a2', syncedAt: NOW });
  });

  it('nothing new and nothing deleted: no database call, only the time is stored', async () => {
    reads([]);
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: false });
    for (const call of [load, add, remove]) expect(call).not.toHaveBeenCalled();
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a1', syncedAt: NOW });
  });

  it('refused, then allowed: an empty read keeps no anchor, so the old runs still come', async () => {
    setConnection('u1', { planId: null, anchor: null, syncedAt: null });
    reads([]);
    await syncHealth('u1', PLAN);
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: null, syncedAt: NOW });
    reads([run('A', 5)], [], 'a3');
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: true });
    expect(read).toHaveBeenLastCalledWith(expect.any(Number), null);
    expect(addedIds()).toEqual([['u1', ['a']]]);
    expect(getConnection('u1')).toMatchObject({ anchor: 'a3' });
  });

  it('a copy of a stored run from another app is not stored (Review Focus 2)', async () => {
    load.mockResolvedValue({ ok: true, runs: [stored('garmin', 5)] });
    reads([run('strava', 5, { startMs: new Date(2027, 0, 5, 6, 1).getTime() })]);
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: false });
    expect(add.mock.calls.flatMap(([, runs]) => runs)).toEqual([]);
  });

  it('the connection drops while runs are saved: the next sync brings them again (Review Focus 3)', async () => {
    reads([run('A', 5)]);
    add.mockResolvedValueOnce({ ok: false, error: 'network' });
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: false, error: 'network' });
    expect(getConnection('u1')).toEqual(ON);
    reads([run('A', 5)]);
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: true });
    expect(read).toHaveBeenLastCalledWith(expect.any(Number), 'a1');
  });

  it.each([['loading', load], ['deleting', remove]])('a failure while %s keeps the old anchor too', async (_, call) => {
    load.mockResolvedValue({ ok: true, runs: [stored('old', 5)] });
    reads([], ['old']);
    call.mockReset().mockResolvedValueOnce({ ok: false, error: 'failed' });
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: false, error: 'failed' });
    expect(getConnection('u1')).toEqual(ON);
  });
});

describe('heart rate allowed after the runs were stored', () => {
  const noHr = (uuid: string, day: number): RunLog => ({ ...stored(uuid, day), avgHr: null });

  it('a full read fills only the stored runs that had none', async () => {
    load.mockResolvedValue({ ok: true, runs: [noHr('a', 5), stored('b', 6), noHr('c', 7)] });
    reads([run('A', 5, { avgHr: 142 }), run('B', 6, { avgHr: 160 }), run('C', 7, { avgHr: null })]);
    expect(await syncHealth('u1', PLAN, true)).toEqual({ ok: true, changed: true });
    expect(fill.mock.calls).toEqual([['u1', [{ ...noHr('a', 5), avgHr: 142 }]]]);
    expect(add).not.toHaveBeenCalled();
  });

  it('a run deleted in the same read is not written back', async () => {
    load.mockResolvedValue({ ok: true, runs: [noHr('a', 5)] });
    reads([run('A', 5)], ['a']);
    await syncHealth('u1', PLAN, true);
    expect(fill).not.toHaveBeenCalled();
  });

  it('a failure keeps the old anchor', async () => {
    load.mockResolvedValue({ ok: true, runs: [noHr('a', 5)] });
    reads([run('A', 5)]);
    fill.mockResolvedValueOnce({ ok: false, error: 'network' });
    expect(await syncHealth('u1', PLAN, true)).toEqual({ ok: false, error: 'network' });
    expect(getConnection('u1')).toEqual(ON);
  });
});

describe('runs deleted in Apple Health', () => {
  it('deletes only the stored ones', async () => {
    load.mockResolvedValue({ ok: true, runs: [stored('old', 5), stored('kept', 6)] });
    reads([], ['old', 'never-stored']);
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: true });
    expect(remove.mock.calls).toEqual([[['old']]]);
  });

  it('a run written again under a new id replaces the deleted one', async () => {
    load.mockResolvedValue({ ok: true, runs: [stored('old', 5)] });
    reads([run('NEW', 5)], ['old']);
    await syncHealth('u1', PLAN);
    expect(addedIds()).toEqual([['u1', ['new']]]);
    expect(remove.mock.calls).toEqual([[['old']]]);
  });
});

describe('runs without a distance (the runner allowed workouts, not distance)', () => {
  it('none has one: keeps the anchor, and the next sync adds the runs once distance can be read', async () => {
    setConnection('u1', { planId: null, anchor: null, syncedAt: null });
    reads([run('A', 5, { distanceM: null }), run('B', 6, { distanceM: null })]);
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: false });
    expect(add).not.toHaveBeenCalled();
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: null, syncedAt: NOW });

    reads([run('A', 5), run('B', 6)], [], 'a3');
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: true });
    expect(read).toHaveBeenLastCalledWith(expect.any(Number), null);
    expect(addedIds()).toEqual([['u1', ['a', 'b']]]);
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a3', syncedAt: NOW });
  });

  it('some have one: distance is allowed, so a run without it (a treadmill) does not hold the anchor back', async () => {
    reads([run('A', 5), run('B', 6, { distanceM: null })]);
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: true });
    expect(addedIds()).toEqual([['u1', ['a']]]);
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a2', syncedAt: NOW });
  });

  it('keeps the anchor it read with, not the one of another plan', async () => {
    reads([run('A', 5, { distanceM: null })]);
    await syncHealth('u1', PLAN);
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a1', syncedAt: NOW });
    reads([run('A', 5, { distanceM: null })]);
    await syncHealth('u1', { ...PLAN, id: 8 });
    expect(getConnection('u1')).toEqual({ planId: 8, anchor: null, syncedAt: NOW });
  });
});

describe('stopped, or signed out, during a sync (Review Focus 5)', () => {
  it.each<[string, () => void, unknown]>([
    ['stopped', () => setConnection('u1', null), null],
    ['another account signed in', () => signedInAs('u2'), ON],
  ])('%s while reading: nothing is loaded or uploaded', async (_, change, after) => {
    const finish = hold(read);
    const sync = syncHealth('u1', PLAN);
    change();
    finish({ runs: [run('A', 5)], deleted: ['old'], anchor: 'a2' });
    expect(await sync).toEqual({ ok: true, changed: false });
    for (const call of [load, add, remove]) expect(call).not.toHaveBeenCalled();
    expect(getConnection('u1')).toEqual(after);
  });

  it.each<[string, () => void, unknown]>([
    ['stopped', () => setConnection('u1', null), null],
    ['another account signed in', () => signedInAs('u2'), ON],
  ])("%s while the stored runs load: they may be another account's, so nothing is written", async (_, change, after) => {
    reads([run('A', 5)], ['old']);
    const finish = hold(load);
    const sync = syncHealth('u1', PLAN);
    await settle();
    change();
    finish({ ok: true, runs: [stored('old', 6)] });
    expect(await sync).toEqual({ ok: true, changed: false });
    for (const call of [add, remove]) expect(call).not.toHaveBeenCalled();
    expect(getConnection('u1')).toEqual(after);
  });

  it.each([['adding', add], ['deleting', remove]])('stopped while %s: it does not switch on again', async (_, call) => {
    load.mockResolvedValue({ ok: true, runs: [stored('old', 6)] });
    reads([run('A', 5)], ['old']);
    const finish = hold(call);
    const sync = syncHealth('u1', PLAN);
    await settle();
    setConnection('u1', null);
    finish({ ok: true });
    expect(await sync).toEqual({ ok: true, changed: true });
    expect(getConnection('u1')).toBeNull();
  });

  it('signed out while adding: deletes nothing, and the next sync reads the deletion again', async () => {
    load.mockResolvedValue({ ok: true, runs: [stored('old', 6)] });
    reads([run('A', 5)], ['old']);
    const finish = hold(add);
    const sync = syncHealth('u1', PLAN);
    await settle();
    signedInAs(null);
    finish({ ok: true });
    await sync;
    expect(remove).not.toHaveBeenCalled();
    expect(getConnection('u1')).toEqual(ON);
  });
});

describe('Apple Health errors', () => {
  it('a locked phone is no failure: nothing is reported', async () => {
    read.mockRejectedValueOnce(nativeError('ERR_HEALTH_LOCKED'));
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: false, error: 'locked' });
    expect(reportFailure).not.toHaveBeenCalled();
    expect(getConnection('u1')).toEqual(ON);
  });

  it('any other error is reported once, by its code only', async () => {
    read.mockRejectedValueOnce(nativeError('ERR_OTHER'));
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: false, error: 'failed' });
    expect(jest.mocked(reportFailure).mock.calls).toEqual([['health', { code: 'ERR_HEALTH' }]]);
    expect(getConnection('u1')).toEqual(ON);
  });
});
