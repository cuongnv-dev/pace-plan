import * as native from '../../../modules/health-runs';

import { readRuns, toSyncedRuns } from '../health';

const raw = { uuid: 'A1', startMs: new Date(2027, 0, 4, 23, 50).getTime(), durationS: 2700.6, distanceM: 8012.4, avgHr: 147.6 };

it('rounds, and keeps the local day of the start for a run past midnight', () =>
  expect(toSyncedRuns([raw])).toEqual([
    { uuid: 'a1', startedAt: new Date(raw.startMs).toISOString(), date: '2027-01-04', distanceM: 8012, durationS: 2701, avgHr: 148 },
  ]));

it.each([[{ distanceM: null }], [{ distanceM: 0.2 }], [{ durationS: 0 }]])('drops a run without km or time: %j', (over) =>
  expect(toSyncedRuns([{ ...raw, ...over }])).toEqual([]));

it.each([12, 260, null])('an impossible heart rate (%s) is left out, not the run', (avgHr) =>
  expect(toSyncedRuns([{ ...raw, avgHr }])[0].avgHr).toBeNull());

// The database refuses 0 m, 0 s and a heart rate outside 30-250, and one refused row fails the whole upload.
it('checks the rounded values, the ones that are stored', () => {
  expect(toSyncedRuns([{ ...raw, distanceM: 0.4 }, { ...raw, durationS: 0.4 }])).toEqual([]);
  expect(toSyncedRuns([{ ...raw, distanceM: 0.5, durationS: 0.5 }])).toMatchObject([{ distanceM: 1, durationS: 1 }]);
  expect(toSyncedRuns([29.4, 29.5, 250.4, 250.5].map((avgHr) => ({ ...raw, avgHr }))).map((r) => r.avgHr)).toEqual([null, 30, 250, null]);
});

it('gives deleted ids in the lower case the database uses', async () => {
  jest.mocked(native.readRuns).mockResolvedValueOnce({ runs: [raw], deleted: ['B2-C3'], anchor: 'next' });
  await expect(readRuns(5, 'last')).resolves.toEqual({ runs: [raw], deleted: ['b2-c3'], anchor: 'next' });
  expect(native.readRuns).toHaveBeenCalledWith(5, 'last');
});
