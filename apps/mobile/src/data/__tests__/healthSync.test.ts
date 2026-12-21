import type { RunLog } from '@paceplan/core';

import { storedSession } from '@/auth/supabase';
import { reportFailure } from '@/monitoring/errors';

import { deviceId, type HealthRun } from '../../../modules/health-runs';
import { readRuns } from '../health';
import { getConnection, setConnection } from '../healthConnection';
import { syncHealth } from '../healthSync';
import { addRuns, deleteRuns, fillRuns, loadRuns, moveAnswers } from '../runsApi';
import { CUTS, fakeSync } from '../testHealth';

jest.mock('../health', () => ({ ...jest.requireActual('../health'), readRuns: jest.fn() }));
jest.mock('../runsApi', () => ({ loadRuns: jest.fn(), addRuns: jest.fn(), deleteRuns: jest.fn(), fillRuns: jest.fn(), moveAnswers: jest.fn() }));
jest.mock('@/monitoring/errors', () => ({ reportFailure: jest.fn() }));

const read = jest.mocked(readRuns);
const load = jest.mocked(loadRuns);
const add = jest.mocked(addRuns);
const remove = jest.mocked(deleteRuns);
const fill = jest.mocked(fillRuns);
const move = jest.mocked(moveAnswers);

const PLAN = { id: 7, first: '2027-01-04', last: '2027-03-14' };
const ON = { planId: 7, anchor: 'a1', syncedAt: '2027-01-05T00:00:00.000Z', version: 1 };
const NOW = '2027-01-10T03:00:00.000Z';

const run = (uuid: string, day: number, over: Partial<HealthRun> = {}): HealthRun => ({
  uuid, startMs: new Date(2027, 0, day, 6).getTime(), endMs: (over.startMs ?? new Date(2027, 0, day, 6).getTime()) + 3000_000, durationS: 3000, distanceM: 10000, avgHr: 150, ...over,
});
const stored = (uuid: string, day: number): RunLog => ({
  uuid, startedAt: new Date(2027, 0, day, 6).toISOString(), date: `2027-01-0${day}`, distanceM: 10000, durationS: 3000, endedAt: new Date(2027, 0, day, 6, 50).toISOString(), avgHr: 150, sessionId: null, freeRun: false,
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
  read.mockResolvedValue({ runs: [], deleted: [], anchor: 'a2' });
  load.mockResolvedValue({ ok: true, runs: [] });
  add.mockResolvedValue({ ok: true });
  remove.mockResolvedValue({ ok: true });
  fill.mockResolvedValue({ ok: true });
  move.mockResolvedValue({ ok: true });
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
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: null, syncedAt: NOW, version: 1, empty: true });
  });

  it('a full read reads everything, then what changed since the stored anchor, and stores the newest anchor', async () => {
    reads([run('A', 5)]);
    reads([], [], 'a3');
    expect(await syncHealth('u1', PLAN, true)).toEqual({ ok: true, changed: true });
    const since = new Date(2027, 0, 4).getTime();
    expect(read.mock.calls).toEqual([[since, null], [since, 'a1']]);
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a3', syncedAt: NOW, version: 1 });
  });

  it('a run written again between the two reads replaces the old one and keeps its answer', async () => {
    load.mockResolvedValue({ ok: true, runs: [{ ...stored('old', 5), sessionId: 7 }] });
    reads([run('OLD', 5)]);
    reads([run('NEW', 5)], ['old'], 'a3');
    await syncHealth('u1', PLAN, true);
    expect(move.mock.calls[0][1]).toEqual([stored('old', 5), { ...stored('new', 5), sessionId: 7 }]);
    expect(remove.mock.calls).toEqual([[['old']]]);
  });

  it('an anchor that iOS refuses does not stop the full read', async () => {
    load.mockResolvedValue({ ok: true, runs: [stored('kept', 6)] });
    reads([run('A', 5)]);
    read.mockRejectedValueOnce(nativeError('ERR_HEALTH'));
    expect(await syncHealth('u1', PLAN, true)).toEqual({ ok: true, changed: true });
    expect(addedIds()).toEqual([['u1', ['a']]]);
    expect(remove).not.toHaveBeenCalled(); // 'kept' is only not listed
    expect(jest.mocked(reportFailure).mock.calls).toEqual([['health', { code: 'ERR_HEALTH' }]]);
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a2', syncedAt: NOW, version: 1 });
  });

  it('a phone that locks between the two reads: nothing is stored, and the anchor stays for the next sync', async () => {
    reads([run('A', 5)]);
    read.mockRejectedValueOnce(nativeError('ERR_HEALTH_LOCKED'));
    expect(await syncHealth('u1', PLAN, true)).toEqual({ ok: false, error: 'locked' });
    expect(add).not.toHaveBeenCalled();
    expect(getConnection('u1')).toEqual(ON);
  });

  it('connected by an older app: everything is read once, for the ends it did not store', async () => {
    setConnection('u1', { planId: 7, anchor: 'a1', syncedAt: ON.syncedAt });
    const old: RunLog = { ...stored('a', 5), endedAt: null };
    load.mockResolvedValue({ ok: true, runs: [old] });
    reads([run('A', 5)]);
    await syncHealth('u1', PLAN);
    expect(read.mock.calls.map(([, anchor]) => anchor)).toEqual([null, 'a1']);
    expect(fill.mock.calls).toEqual([['u1', [stored('a', 5)]]]);
    await syncHealth('u1', PLAN);
    expect(read.mock.calls.map(([, anchor]) => anchor)).toEqual([null, 'a1', 'a2']);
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
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a2', syncedAt: NOW, version: 1 });
  });

  it('nothing new and nothing deleted: no database call, only the time is stored', async () => {
    reads([]);
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: false });
    for (const call of [load, add, remove]) expect(call).not.toHaveBeenCalled();
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a1', syncedAt: NOW, version: 1 });
  });

  it('refused, then allowed: an empty read keeps no anchor, so the old runs still come', async () => {
    setConnection('u1', { planId: null, anchor: null, syncedAt: null });
    reads([]);
    await syncHealth('u1', PLAN);
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: null, syncedAt: NOW, version: 1, empty: true });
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

describe('a read of everything that finds no run (A80)', () => {
  it('is kept until a run is found again: access may have been taken away', async () => {
    load.mockResolvedValue({ ok: true, runs: [stored('a', 5)] });
    reads([]);
    expect(await syncHealth('u1', PLAN, true)).toEqual({ ok: true, changed: false });
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a1', syncedAt: NOW, version: 1, empty: true });
    read.mockClear();
    await syncHealth('u1', PLAN); // the next automatic sync reads everything too
    expect(read.mock.calls.map(([, anchor]) => anchor)).toEqual([null, 'a1']);
    expect(getConnection('u1')).toMatchObject({ empty: true });
    reads([run('A', 5)]);
    reads([], [], 'a3');
    await syncHealth('u1', PLAN);
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a3', syncedAt: NOW, version: 1 });
  });

  it('nothing new since the anchor says nothing about access', async () => {
    reads([]);
    await syncHealth('u1', PLAN);
    expect(getConnection('u1')).not.toHaveProperty('empty', true);
  });
});

describe('a run that an app wrote again under a new id keeps the answer (A79)', () => {
  const picked = (uuid: string, day: number): RunLog => ({ ...stored(uuid, day), sessionId: 7 });
  const released = (uuid: string, day: number): RunLog => ({ ...stored(uuid, day), freeRun: true });
  const order = () => [move, add, fill, remove].flatMap((m, i) => m.mock.invocationCallOrder.map((n) => [n, ['move', 'add', 'fill', 'remove'][i]] as const)).sort(([a], [b]) => a - b).map(([, name]) => name);

  it('one request takes the session from the old run and gives it to the new one, before the old one is deleted', async () => {
    load.mockResolvedValue({ ok: true, runs: [picked('old', 5)] });
    reads([run('NEW', 5), run('B', 6)], ['old']);
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: true });
    expect(move.mock.calls).toEqual([['u1', [{ ...stored('old', 5), sessionId: null }, picked('new', 5)]]]);
    expect(addedIds()).toEqual([['u1', ['new', 'b']]]); // 'new' is stored by then and stays untouched
    expect(remove.mock.calls).toEqual([[['old']]]);
    expect(order()).toEqual(['move', 'add', 'remove']);
  });

  it('a release is kept too, so the run is not tied again by itself', async () => {
    load.mockResolvedValue({ ok: true, runs: [released('old', 5)] });
    reads([run('NEW', 5)], ['old']);
    await syncHealth('u1', PLAN);
    expect(move.mock.calls).toEqual([['u1', [released('new', 5)]]]);
  });

  it('without an answer there is no request for it', async () => {
    load.mockResolvedValue({ ok: true, runs: [stored('old', 5)] });
    reads([run('NEW', 5)], ['old']);
    await syncHealth('u1', PLAN);
    expect(move).not.toHaveBeenCalled();
  });

  it('ended while the answer is moved: nothing is deleted, and the next sync does all of it', async () => {
    load.mockResolvedValue({ ok: true, runs: [picked('old', 5)] });
    reads([run('NEW', 5)], ['old']);
    move.mockResolvedValueOnce({ ok: false, error: 'network' });
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: false, error: 'network' });
    for (const call of [add, remove]) expect(call).not.toHaveBeenCalled();
    expect(getConnection('u1')).toEqual(ON);
  });

  it('ended after the move: the next sync only deletes the old run', async () => {
    load.mockResolvedValue({ ok: true, runs: [stored('old', 5), picked('new', 5)] });
    reads([run('NEW', 5)], ['old']);
    await syncHealth('u1', PLAN);
    for (const call of [move, add]) expect(call).not.toHaveBeenCalled();
    expect(remove.mock.calls).toEqual([[['old']]]);
  });

  it('an older app stored the new run and stopped before deleting the old one: the answer still moves', async () => {
    load.mockResolvedValue({ ok: true, runs: [picked('old', 5), stored('new', 5)] });
    reads([run('NEW', 5)], ['old']);
    await syncHealth('u1', PLAN);
    expect(move.mock.calls).toEqual([['u1', [{ ...stored('old', 5), sessionId: null }, picked('new', 5)]]]);
    expect(remove.mock.calls).toEqual([[['old']]]);
  });

  it('300 rewritten runs take as many write requests as one', async () => {
    const ids = Array.from({ length: 300 }, (_, i) => i);
    const at = (i: number) => new Date(2027, 0, 4, 2 * i).getTime();
    const old = ids.map((i): RunLog => ({ ...stored(`old${i}`, 4), startedAt: new Date(at(i)).toISOString(), endedAt: new Date(at(i) + 3000_000).toISOString(), sessionId: i }));
    load.mockResolvedValue({ ok: true, runs: old });
    reads(ids.map((i) => run(`NEW${i}`, 4, { startMs: at(i) })), old.map((r) => r.uuid));
    await syncHealth('u1', PLAN);
    expect(order()).toEqual(['move', 'add', 'remove']);
    expect(move.mock.calls[0][1]).toHaveLength(600);
  });
});

describe('a run with a long pause (A78)', () => {
  const at = (h: number, m: number) => new Date(2027, 0, 5, h, m).getTime();
  // 06:00 to 07:30 with 50 minutes of pause; another app wrote its second part alone.
  const watch = run('WATCH', 5, { startMs: at(6, 0), endMs: at(7, 30), durationS: 2400 });
  const part = run('PART', 5, { startMs: at(6, 50), endMs: at(7, 10), durationS: 1200, distanceM: 4000 });

  it('is counted once when the end is known', async () => {
    reads([watch, part]);
    await syncHealth('u1', PLAN);
    expect(add.mock.calls[0][1]).toEqual([expect.objectContaining({ uuid: 'watch', endedAt: new Date(at(7, 30)).toISOString() })]);
  });

  it('a run stored by an older app without its end gets it from a full read, and its part is not added', async () => {
    const old: RunLog = { ...stored('watch', 5), durationS: 2400, endedAt: null };
    load.mockResolvedValue({ ok: true, runs: [old] });
    reads([watch, part]);
    expect(await syncHealth('u1', PLAN, true)).toEqual({ ok: true, changed: true });
    expect(fill.mock.calls).toEqual([['u1', [{ ...old, endedAt: new Date(at(7, 30)).toISOString() }]]]);
    expect(add).not.toHaveBeenCalled();
  });
});

describe('runs without a distance (the runner allowed workouts, not distance)', () => {
  it('none has one: keeps the anchor, and the next sync adds the runs once distance can be read', async () => {
    setConnection('u1', { planId: null, anchor: null, syncedAt: null });
    reads([run('A', 5, { distanceM: null }), run('B', 6, { distanceM: null })]);
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: false });
    expect(add).not.toHaveBeenCalled();
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: null, syncedAt: NOW, version: 1, empty: true });

    reads([run('A', 5), run('B', 6)], [], 'a3');
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: true });
    expect(read).toHaveBeenLastCalledWith(expect.any(Number), null);
    expect(addedIds()).toEqual([['u1', ['a', 'b']]]);
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a3', syncedAt: NOW, version: 1 });
  });

  it('some have one: distance is allowed, so a run without it (a treadmill) does not hold the anchor back', async () => {
    reads([run('A', 5), run('B', 6, { distanceM: null })]);
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: true });
    expect(addedIds()).toEqual([['u1', ['a']]]);
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a2', syncedAt: NOW, version: 1 });
  });

  it('keeps the anchor it read with, not the one of another plan', async () => {
    reads([run('A', 5, { distanceM: null })]);
    await syncHealth('u1', PLAN);
    expect(getConnection('u1')).toEqual({ planId: 7, anchor: 'a1', syncedAt: NOW, version: 1 });
    reads([run('A', 5, { distanceM: null })]);
    await syncHealth('u1', { ...PLAN, id: 8 });
    expect(getConnection('u1')).toEqual({ planId: 8, anchor: null, syncedAt: NOW, version: 1, empty: true });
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

/** The syncs run on an Apple Health and a database in memory; this phone has not synced yet. */
function memoryFake() {
  const fake = fakeSync();
  read.mockImplementation(fake.readRuns);
  load.mockImplementation(fake.loadRuns);
  move.mockImplementation(fake.moveAnswers);
  add.mockImplementation(fake.addRuns);
  fill.mockImplementation(fake.fillRuns);
  remove.mockImplementation(fake.deleteRuns);
  setConnection('u1', { planId: null, anchor: null, syncedAt: null });
  return fake;
}

describe('a much longer copy of a stored run (A107)', () => {
  // The first 3 km of a run that another app has from start to end.
  const stub = run('STUB', 5, { endMs: new Date(2027, 0, 5, 6, 18).getTime(), durationS: 1080, distanceM: 3000 });
  const long = stored('long', 5);
  const answers = [{ sessionId: 7, freeRun: false }, { sessionId: null, freeRun: true }];
  const withStub = async (answer: Partial<RunLog>) => {
    const fake = memoryFake();
    fake.save(stub);
    await syncHealth('u1', PLAN);
    fake.rows.set('stub', { ...(fake.rows.get('stub') as RunLog), ...answer });
    return fake;
  };

  it.each([{}, ...answers])('takes its place and keeps its answer: %o', async (answer) => {
    const fake = await withStub(answer);
    fake.save(run('LONG', 5));
    expect(await syncHealth('u1', PLAN)).toEqual({ ok: true, changed: true });
    expect([...fake.rows.values()]).toEqual([{ ...long, ...answer }]);
    // Read again, the short one does not come back.
    expect(await syncHealth('u1', PLAN, true)).toEqual({ ok: true, changed: false });
    expect([...fake.rows.values()]).toEqual([{ ...long, ...answer }]);
  });

  it.each(CUTS.flatMap((cut) => answers.flatMap((answer) => [false, true].map((full) => ({ ...cut, answer, full })))))(
    'cut at $at (applied: $applied), then a sync (full: $full), $answer: one run, with the answer',
    async ({ at, applied, answer, full }) => {
      const fake = await withStub(answer);
      fake.save(run('LONG', 5));
      fake.state.cut = { at, applied };
      expect(await syncHealth('u1', PLAN)).toEqual({ ok: false, error: 'network' });
      // At every moment one stored run holds the answer.
      expect([...fake.rows.values()].filter((r) => r.sessionId === 7 || r.freeRun).length).toBeGreaterThan(0);
      expect(await syncHealth('u1', PLAN, full)).toMatchObject({ ok: true });
      expect([...fake.rows.values()]).toEqual([{ ...long, ...answer }]);
    },
  );

  it('two phones, one of them with the short copy only: the long one stays, whoever syncs last', async () => {
    const fake = await withStub(answers[0]);
    const other = getConnection('u1');
    fake.save(run('LONG', 5));
    await syncHealth('u1', PLAN);
    for (let i = 0; i < 2; i++) {
      setConnection('u1', other);
      read.mockResolvedValueOnce({ runs: [stub], deleted: [], anchor: '1' }).mockResolvedValueOnce({ runs: [], deleted: [], anchor: '1' });
      expect(await syncHealth('u1', PLAN, true)).toEqual({ ok: true, changed: false });
      expect(await syncHealth('u1', PLAN, true)).toEqual({ ok: true, changed: false }); // the phone with both
      expect([...fake.rows.values()]).toEqual([{ ...long, ...answers[0] }]);
    }
  });

  it('stored by an older app without its end: the end read now counts', async () => {
    const part = run('PART', 5, { durationS: 600, distanceM: 2000, endMs: new Date(2027, 0, 5, 6, 40).getTime() });
    const fake = memoryFake();
    fake.rows.set('part', { ...stored('part', 5), endedAt: null, durationS: 600, distanceM: 2000, sessionId: 7 });
    fake.save(part);
    fake.save(run('LONG', 5, { startMs: new Date(2027, 0, 5, 6, 15).getTime(), endMs: new Date(2027, 0, 5, 7, 5).getTime() })); // without that end: two runs
    await syncHealth('u1', PLAN, true);
    expect([...fake.rows.values()]).toMatchObject([{ uuid: 'long', sessionId: 7 }]);
  });

  it.each([
    ['3 km, paused after 18 minutes', { durationS: 1080, distanceM: 3000 }],
    ['10.1 km without a heart rate, from a watch stopped late', { durationS: 7200, distanceM: 10100, avgHr: null }],
  ])('a copy that ended after 120 minutes with %s: the stored 10 km stay, with their pick', async (_n, over) => {
    const fake = memoryFake();
    fake.save(run('WHOLE', 5));
    await syncHealth('u1', PLAN);
    fake.rows.set('whole', { ...(fake.rows.get('whole') as RunLog), sessionId: 7 });
    fake.save(run('OTHER', 5, { ...over, endMs: new Date(2027, 0, 5, 8).getTime() }));
    for (const full of [false, true]) {
      await syncHealth('u1', PLAN, full);
      expect([...fake.rows.values()]).toEqual([{ ...stored('whole', 5), sessionId: 7 }]);
    }
  });
});

describe('a sync cut at any write, then a read of everything', () => {
  const answers = [{ sessionId: 7, freeRun: false }, { sessionId: null, freeRun: true }];
  it.each(CUTS.flatMap((cut) => answers.flatMap((answer) => [false, true].map((full) => ({ ...cut, answer, full })))))(
    'cut at $at (applied: $applied), first sync full: $full, $answer: the deleted run goes and the new one has the answer',
    async ({ at, applied, answer, full }) => {
      const fake = memoryFake();
      const old = run('OLD', 5);
      fake.save(old);
      await syncHealth('u1', PLAN);
      fake.rows.set('old', { ...(fake.rows.get('old') as RunLog), ...answer });

      fake.remove(old);
      fake.save(run('NEW', 5));
      fake.save(run('B', 6));
      fake.state.cut = { at, applied };
      expect(await syncHealth('u1', PLAN, full)).toEqual({ ok: false, error: 'network' });
      expect(await syncHealth('u1', PLAN, true)).toMatchObject({ ok: true });
      expect([...fake.rows.values()].sort((a, b) => a.date.localeCompare(b.date))).toEqual([{ ...stored('new', 5), ...answer }, stored('b', 6)]);
    },
  );

  it('access turned off and then on again: a run deleted meanwhile still goes', async () => {
    load.mockResolvedValue({ ok: true, runs: [stored('old', 5)] });
    await syncHealth('u1', PLAN, true); // finds nothing
    expect(remove).not.toHaveBeenCalled();
    reads([run('B', 6)]);
    reads([], ['old'], 'a3');
    await syncHealth('u1', PLAN);
    expect(read).toHaveBeenLastCalledWith(expect.any(Number), 'a1');
    expect(remove.mock.calls).toEqual([[['old']]]);
  });
});
