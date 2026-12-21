import type { RunLog, SyncedRun } from '@paceplan/core';

import { fakeQuery } from '@/auth/__mocks__/supabase';
import { supabase } from '@/auth/supabase';

import { addRuns, deleteRuns, fillHeartRates, linkRuns, loadRuns } from '../runsApi';

const db = jest.mocked(supabase);
const NETWORK = { data: null, error: { message: 'FetchError: Network request failed', code: '' }, status: 0 };
const run: SyncedRun = { uuid: 'a', startedAt: '2027-01-04T07:00:00.000Z', date: '2027-01-04', distanceM: 8000, durationS: 2700, endedAt: null, avgHr: 150 };
const row = { user_id: 'u1', health_uuid: 'a', started_at: '2027-01-04T07:00:00.000Z', run_date: '2027-01-04', distance_m: 8000, duration_s: 2700, avg_hr: 150 };

beforeEach(() => jest.clearAllMocks());

describe('loadRuns', () => {
  it('reads the runs from a day on, oldest first, and maps them', async () => {
    const q = fakeQuery({
      data: [{ health_uuid: 'a', started_at: '2027-01-04T07:00:00+00:00', run_date: '2027-01-04', distance_m: 8000, duration_s: 2700, avg_hr: null, session_id: 5, free_run: false }],
    });
    db.from.mockReturnValue(q as never);
    expect(await loadRuns('2027-01-01')).toEqual({ ok: true, runs: [{ ...run, avgHr: null, sessionId: 5, freeRun: false }] });
    expect(db.from).toHaveBeenCalledWith('run_logs');
    expect(q.calls).toContainEqual(['gte', ['run_date', '2027-01-01']]);
    expect(q.calls).toContainEqual(['order', ['started_at', { ascending: true }]]);
  });

  it('gives startedAt as one ISO form, whatever offset text Postgres sends', async () => {
    db.from.mockReturnValue(
      fakeQuery({ data: [{ health_uuid: 'a', started_at: '2027-01-04T14:00:00+07:00', run_date: '2027-01-04', distance_m: 1, duration_s: 1, avg_hr: null, session_id: null, free_run: true }] }) as never,
    );
    const res = await loadRuns('2027-01-01');
    expect(res.ok && res.runs[0].startedAt).toBe('2027-01-04T07:00:00.000Z');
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

describe('fillHeartRates', () => {
  it('updates stored rows without sending the session answer, so one given meanwhile stays', async () => {
    const q = fakeQuery({});
    db.from.mockReturnValue(q as never);
    const answered: RunLog = { ...run, sessionId: 5, freeRun: false };
    expect(await fillHeartRates('u1', [answered])).toEqual({ ok: true });
    expect(q.calls).toEqual([['upsert', [[row], { onConflict: 'user_id,health_uuid' }]]]);
  });

  it('no network is a network error', async () => {
    db.from.mockReturnValue(fakeQuery(NETWORK) as never);
    expect(await fillHeartRates('u1', [run])).toEqual({ ok: false, error: 'network' });
  });
});

describe('linkRuns', () => {
  const released: RunLog = { ...run, sessionId: null, freeRun: true };
  const chosen: RunLog = { ...run, uuid: 'b', sessionId: 5, freeRun: false };

  it('upserts full rows in the given order, without the answers stored later', async () => {
    const q = fakeQuery({});
    db.from.mockReturnValue(q as never);
    expect(await linkRuns('u1', [released, chosen])).toEqual({ ok: true });
    expect(q.calls).toEqual([
      ['upsert', [[{ ...row, session_id: null, free_run: true }, { ...row, health_uuid: 'b', session_id: 5, free_run: false }], { onConflict: 'user_id,health_uuid' }]],
    ]);
    const sent = (q.calls[0][1][0] as object[])[0];
    expect(sent).not.toHaveProperty('feel');
    expect(sent).not.toHaveProperty('bad_conditions');
    expect(sent).not.toHaveProperty('notes');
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

describe('deleteRuns', () => {
  it('deletes by Apple Health id', async () => {
    const q = fakeQuery({});
    db.from.mockReturnValue(q as never);
    expect(await deleteRuns(['a', 'b'])).toEqual({ ok: true });
    expect(q.calls).toEqual([['delete', []], ['in', ['health_uuid', ['a', 'b']]]]);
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
