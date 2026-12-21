import type { RunLog, SyncedRun } from '@paceplan/core';

import { fakeQuery } from '@/auth/__mocks__/supabase';
import { supabase } from '@/auth/supabase';

import { addRuns, deleteRuns, fillRuns, linkRuns, loadRuns, moveAnswers } from '../runsApi';

const db = jest.mocked(supabase);
const NETWORK = { data: null, error: { message: 'FetchError: Network request failed', code: '' }, status: 0 };
const run: SyncedRun = { uuid: 'a', startedAt: '2027-01-04T07:00:00.000Z', date: '2027-01-04', distanceM: 8000, durationS: 2700, endedAt: '2027-01-04T07:50:00.000Z', avgHr: 150 };
const row = { user_id: 'u1', health_uuid: 'a', started_at: '2027-01-04T07:00:00.000Z', run_date: '2027-01-04', distance_m: 8000, duration_s: 2700, ended_at: '2027-01-04T07:50:00.000Z', avg_hr: 150 };

beforeEach(() => jest.clearAllMocks());

describe('loadRuns', () => {
  it('reads the runs from a day on, oldest first, and maps them', async () => {
    const q = fakeQuery({
      data: [{ health_uuid: 'a', started_at: '2027-01-04T07:00:00+00:00', run_date: '2027-01-04', distance_m: 8000, duration_s: 2700, ended_at: '2027-01-04T07:50:00+00:00', avg_hr: null, session_id: 5, free_run: false }],
    });
    db.from.mockReturnValue(q as never);
    expect(await loadRuns('2027-01-01')).toEqual({ ok: true, runs: [{ ...run, avgHr: null, sessionId: 5, freeRun: false }] });
    expect(db.from).toHaveBeenCalledWith('run_logs');
    expect(q.calls).toContainEqual(['gte', ['run_date', '2027-01-01']]);
    expect(q.calls.filter(([m]) => m === 'order')).toEqual([['order', ['started_at', { ascending: true }]], ['order', ['health_uuid', { ascending: true }]]]);
  });

  it('reads pages of 1000 until one is short: the server gives no more at once and says nothing (A71)', async () => {
    const pageOf = (from: number, count: number) =>
      fakeQuery({ data: Array.from({ length: count }, (_, i) => ({ health_uuid: `r${from + i}`, started_at: '2027-01-04T07:00:00Z', run_date: '2027-01-04', distance_m: 1, duration_s: 1, ended_at: null, avg_hr: null, session_id: null, free_run: false })) });
    const pages = [pageOf(0, 1000), pageOf(1000, 1000), pageOf(2000, 1)];
    for (const q of pages) db.from.mockReturnValueOnce(q as never);
    const res = await loadRuns('2027-01-01');
    expect(res.ok && [res.runs.length, res.runs[2000].uuid]).toEqual([2001, 'r2000']);
    expect(pages.map((q) => q.calls.find(([m]) => m === 'range')?.[1])).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it('a later page that fails is an error, not a shorter list', async () => {
    db.from.mockReturnValueOnce(fakeQuery({ data: Array.from({ length: 1000 }, () => ({ started_at: '2027-01-04T07:00:00Z', ended_at: null })) }) as never).mockReturnValueOnce(fakeQuery(NETWORK) as never);
    expect(await loadRuns('2027-01-01')).toEqual({ ok: false, error: 'network' });
  });

  it('gives startedAt as one ISO form, whatever offset text Postgres sends', async () => {
    db.from.mockReturnValue(
      fakeQuery({ data: [{ health_uuid: 'a', started_at: '2027-01-04T14:00:00+07:00', run_date: '2027-01-04', distance_m: 1, duration_s: 1, ended_at: null, avg_hr: null, session_id: null, free_run: true }] }) as never,
    );
    const res = await loadRuns('2027-01-01');
    expect(res.ok && res.runs[0]).toMatchObject({ startedAt: '2027-01-04T07:00:00.000Z', endedAt: null }); // no end: stored by an older app
  });

  it('a failed read is an error', async () => {
    db.from.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await loadRuns('2027-01-01')).toEqual({ ok: false, error: 'network' });
  });
});

describe('addRuns', () => {
  it('upserts new rows and leaves a stored id untouched', async () => {
    const q = fakeQuery({});
    db.from.mockReturnValue(q as never);
    expect(await addRuns('u1', [run])).toEqual({ ok: true });
    expect(q.calls).toContainEqual(['upsert', [[row], { onConflict: 'user_id,health_uuid', ignoreDuplicates: true }]]);
  });

  it('sends nothing for an empty list', async () => {
    expect(await addRuns('u1', [])).toEqual({ ok: true });
    expect(db.from).not.toHaveBeenCalled();
  });

  it('no network is a network error', async () => {
    db.from.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await addRuns('u1', [run])).toEqual({ ok: false, error: 'network' });
  });
});

describe('fillRuns', () => {
  it('updates stored rows without sending the session answer, so one given meanwhile stays', async () => {
    const q = fakeQuery({});
    db.from.mockReturnValue(q as never);
    const answered: RunLog = { ...run, sessionId: 5, freeRun: false };
    expect(await fillRuns('u1', [answered])).toEqual({ ok: true });
    expect(q.calls).toEqual([['upsert', [[row], { onConflict: 'user_id,health_uuid' }]]]);
  });

  it('no network is a network error', async () => {
    db.from.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await fillRuns('u1', [run])).toEqual({ ok: false, error: 'network' });
  });
});

describe('linkRuns', () => {
  const released: RunLog = { ...run, sessionId: null, freeRun: true };
  const chosen: RunLog = { ...run, uuid: 'b', sessionId: 5, freeRun: false };

  it('updates only the answer of stored rows, one after the other in the given order; it never inserts (A32)', async () => {
    const order: string[] = [];
    const answer = (id: string) => {
      const q = fakeQuery({ data: [{ id: 1 }] });
      db.from.mockImplementationOnce(() => (order.push(id), q) as never);
      return q;
    };
    const [first, second] = [answer('a'), answer('b')];
    expect(await linkRuns('u1', [released, chosen])).toEqual({ ok: true });
    expect(order).toEqual(['a', 'b']);
    const calls = (uuid: string, values: object) => [['update', [values]], ['eq', ['user_id', 'u1']], ['eq', ['health_uuid', uuid]], ['select', ['id']]];
    expect(first.calls).toEqual(calls('a', { session_id: null, free_run: true }));
    expect(second.calls).toEqual(calls('b', { session_id: 5, free_run: false }));
  });

  it.each([
    ['is gone, deleted by a sync of another phone', { data: [] }],
    ['is refused, because another phone gave the session a run', { error: { code: '23505' }, status: 409 }],
  ])('a run that %s is a failure, and nothing after it is written', async (_, answer) => {
    db.from.mockReturnValue(fakeQuery(answer) as never);
    expect(await linkRuns('u1', [released, chosen])).toEqual({ ok: false, error: 'failed' });
    expect(db.from).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['works', { data: [{ id: 1 }] }],
    ['fails too', NETWORK],
  ])('the picked run fails after the other gave the session up: that one gets it back, tried once (%s)', async (_, again) => {
    const back = fakeQuery(again);
    for (const q of [fakeQuery({ data: [{ id: 1 }] }), fakeQuery(NETWORK), back]) db.from.mockReturnValueOnce(q as never);
    expect(await linkRuns('u1', [{ ...released, freeRun: false }, chosen])).toEqual({ ok: false, error: 'network' });
    expect(back.calls.slice(0, 3)).toEqual([['update', [{ session_id: 5, free_run: false }]], ['eq', ['user_id', 'u1']], ['eq', ['health_uuid', 'a']]]);
    expect(db.from).toHaveBeenCalledTimes(3);
  });

  it('sends nothing for an empty list', async () => {
    expect(await linkRuns('u1', [])).toEqual({ ok: true });
    expect(db.from).not.toHaveBeenCalled();
  });

  it('no network is a network error', async () => {
    db.from.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await linkRuns('u1', [chosen])).toEqual({ ok: false, error: 'network' });
  });
});

describe('moveAnswers', () => {
  it('writes full rows with their answers in one request, in the given order', async () => {
    const q = fakeQuery({});
    db.from.mockReturnValue(q as never);
    const old: RunLog = { ...run, sessionId: null, freeRun: false };
    expect(await moveAnswers('u1', [old, { ...run, uuid: 'b', sessionId: 5, freeRun: false }])).toEqual({ ok: true });
    expect(q.calls).toEqual([
      ['upsert', [[{ ...row, session_id: null, free_run: false }, { ...row, health_uuid: 'b', session_id: 5, free_run: false }], { onConflict: 'user_id,health_uuid' }]],
    ]);
  });
});

describe('deleteRuns', () => {
  it('deletes by Apple Health id', async () => {
    const q = fakeQuery({});
    db.from.mockReturnValue(q as never);
    expect(await deleteRuns(['a', 'b'])).toEqual({ ok: true });
    expect(q.calls).toEqual([['delete', []], ['in', ['health_uuid', ['a', 'b']]]]);
  });

  it('sends groups of 100 ids: they travel in the URL, which has a limit (A31)', async () => {
    const ids = Array.from({ length: 250 }, (_, i) => `r${i}`);
    const groups = [0, 1, 2].map(() => fakeQuery({}));
    for (const q of groups) db.from.mockReturnValueOnce(q as never);
    expect(await deleteRuns(ids)).toEqual({ ok: true });
    expect(groups.map((q) => q.calls[1][1][1])).toEqual([ids.slice(0, 100), ids.slice(100, 200), ids.slice(200)]);
  });

  it('a group that fails ends it: the next sync deletes the rest', async () => {
    db.from.mockReturnValueOnce(fakeQuery({}) as never).mockReturnValueOnce(fakeQuery(NETWORK) as never);
    expect(await deleteRuns(Array.from({ length: 250 }, (_, i) => `r${i}`))).toEqual({ ok: false, error: 'network' });
    expect(db.from).toHaveBeenCalledTimes(2);
  });

  it('sends nothing for an empty list', async () => {
    expect(await deleteRuns([])).toEqual({ ok: true });
    expect(db.from).not.toHaveBeenCalled();
  });

  it('no network is a network error', async () => {
    db.from.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await deleteRuns(['a'])).toEqual({ ok: false, error: 'network' });
  });
});
