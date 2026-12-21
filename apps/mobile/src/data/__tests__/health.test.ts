import { toIsoDate } from '@/i18n/isoDate';

import * as native from '../../../modules/health-runs';

import { readRuns, requestAccess, toSyncedRuns } from '../health';

// Jest has no native SettingsManager: stand in for UserDefaults holding `-e2eRunKm 8`.
const mockDefaults: Record<string, unknown> = {};
jest.mock('react-native/Libraries/Settings/NativeSettingsManager', () => ({
  getConstants: () => ({ settings: mockDefaults }),
}));

const raw = { uuid: 'A1', startMs: new Date(2027, 0, 4, 23, 50).getTime(), endMs: new Date(2027, 0, 5, 0, 45).getTime(), durationS: 2700.6, distanceM: 8012.4, avgHr: 147.6 };

it('rounds, and keeps the local day of the start for a run past midnight', () =>
  expect(toSyncedRuns([raw])).toEqual([
    { uuid: 'a1', startedAt: new Date(raw.startMs).toISOString(), date: '2027-01-04', distanceM: 8012, durationS: 2701, endedAt: new Date(raw.endMs).toISOString(), avgHr: 148 },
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

describe('the E2E run', () => {
  const original = process.env.EXPO_PUBLIC_E2E;
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => {
    delete mockDefaults.e2eRunKm;
    if (original === undefined) delete process.env.EXPO_PUBLIC_E2E;
    else process.env.EXPO_PUBLIC_E2E = original;
  });

  it.each([
    ['a normal build, even with the launch argument', undefined, '8'],
    ['an E2E build started without the argument', '1', undefined],
    ['an E2E build started with an argument that is no distance', '1', 'abc'],
  ])('is not used in %s', async (_, e2e, km) => {
    if (e2e) process.env.EXPO_PUBLIC_E2E = e2e;
    else delete process.env.EXPO_PUBLIC_E2E;
    if (km) mockDefaults.e2eRunKm = km;
    jest.mocked(native.readRuns).mockResolvedValueOnce({ runs: [raw], deleted: [], anchor: 'next' });
    await requestAccess();
    expect(native.requestAccess).toHaveBeenCalledTimes(1);
    await expect(readRuns(5, null)).resolves.toMatchObject({ runs: [raw] });
  });

  // iOS gives a launch argument as text; a number must work too.
  it.each(['8', 8])('replaces Apple Health in an E2E build started with the argument %j: the same run at every read', async (km) => {
    process.env.EXPO_PUBLIC_E2E = '1';
    mockDefaults.e2eRunKm = km;
    await requestAccess();
    const first = await readRuns(0, null);
    expect(first).toMatchObject({ deleted: [], anchor: expect.any(String) });
    expect(await readRuns(0, first.anchor)).toEqual(first);
    const start = new Date();
    start.setHours(0, 5, 0, 0);
    expect(toSyncedRuns(first.runs)).toEqual([
      { uuid: expect.stringMatching(/^[0-9a-f-]{36}$/), startedAt: start.toISOString(), date: toIsoDate(start), distanceM: 8000, durationS: 2700, endedAt: new Date(start.getTime() + 2_700_000).toISOString(), avgHr: null },
    ]);
    expect(native.requestAccess).not.toHaveBeenCalled();
    expect(native.readRuns).not.toHaveBeenCalled();
  });
});
