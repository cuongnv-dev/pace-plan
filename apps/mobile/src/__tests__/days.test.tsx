import { addDays, daysBetween, formatMinSec, formatPace, generatePlan, pacesForVdot, validatePlanInput, type IsoDate, type Plan, type PlanInput } from '@paceplan/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, ScrollView } from 'react-native';

import { fakeQuery } from '@/auth/__mocks__/supabase';
import { supabase } from '@/auth/supabase';
import { sessionTitle } from '@/components';
import { toSyncedRuns } from '@/data/health';
import { loadPlanData } from '@/data/planApi';
import { toPlanRows } from '@/data/planRows.logic';
import i18n from '@/i18n';
import { formatDate } from '@/i18n/formatDate';
import { fromIsoDate, toIsoDate } from '@/i18n/isoDate';
import CreatePlanScreen from '@/screens/create-plan/CreatePlanScreen';
import PlanScreen from '@/screens/plan/PlanScreen';
import SessionScreen from '@/screens/session/SessionScreen';
import TodayScreen from '@/screens/today/TodayScreen';
import { dark } from '@/theme/themes';

// The three screens a runner opens every day, on every kind of day of a 26-week plan across New Year and four clock
// changes. Run it in another zone with QA_TZ (jest.global-setup.ts): no expected value here depends on the zone.

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
const mockRouter = { navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
let mockDate: string;
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({ date: mockDate }), useFocusEffect: () => {}, useCanGoBack: () => true }));
jest.mock('@/auth/SessionProvider', () => ({ useSession: () => ({ session: { user: { id: 'u1' } } }) }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));
jest.mock('@/data/HealthSyncProvider', () => ({ useHealthSync: () => ({ available: true, connection: 'on', syncing: false }) }));

const START = '2026-10-18'; // a Sunday
const RACE = '2027-04-18'; // a Sunday, 182 days later
const NEW_YEAR = '2027-01-01'; // the VDOT goes from 50 to 52 ten minutes into this day
/** 7 runs a week: a session on every day, so also on the day the VDOT changes. The FM plan below has the rest days. */
const hm: PlanInput = {
  goal: 'HM', today: START, raceDate: RACE, goalTimeS: 6300, runsPerWeek: 7, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22,
  vdot: 50, consistentWeeks: '6+',
};
const fm: PlanInput = { ...hm, goal: 'FM', goalTimeS: 14400, runsPerWeek: 5, fastWorkouts6w: true, fmPlan: '2Q' };
const PLANS = [['HM', hm], ['FM', fm]] as const;

/** A local clock time on an ISO day. */
const at = (date: IsoDate, h = 9, min = 0, s = 0) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, h, min, s);
};
/** The first and last second of a day, and the hour that a clock change skips or repeats. */
const CLOCKS = [[0, 0, 0], [23, 59, 59], [2, 30, 0], [0, 30, 0], [12, 0, 0]] as const;

const sessionsOf = (plan: Plan) => plan.weeks.flatMap((week) => week.sessions.map((session) => ({ session, week })));

/** The plan as the app reads it back from the database, with a VDOT confirmed just after midnight on New Year's Day. */
const load = async (input: PlanInput, runs: { date: IsoDate; h: number; min: number }[] = []): Promise<Plan> => {
  const plan = generatePlan(input);
  const rows = toPlanRows(plan);
  const synced = toSyncedRuns(runs.map(({ date, h, min }, i) => ({ uuid: `run-${i}`, startMs: at(date, h, min).getTime(), endMs: at(date, h, min).getTime() + 2_700_000, durationS: 2700, distanceM: 8000, avgHr: 148 })));
  const tables: Record<string, unknown> = {
    vdot_history: [
      { id: 2, vdot: 52, applied_at: at(NEW_YEAR, 0, 10).toISOString(), results: null },
      { id: 1, vdot: 50, applied_at: at(addDays(input.today, -1), 23, 50).toISOString(), results: null },
    ],
    plans: { id: 1, input, weeks: rows.p_weeks, peak_km: rows.p_peak_km, max_long_run_km: rows.p_max_long_run_km },
    // This stand-in does not filter: made before every session, the plan leaves no race of an earlier plan.
    planned_sessions: rows.p_sessions.map((r, i) => ({ ...r, id: 100 + i, plans: { today: addDays(input.today, -1) } })),
    run_logs: synced.map((r) => ({
      health_uuid: r.uuid, started_at: r.startedAt, run_date: r.date, distance_m: r.distanceM, duration_s: r.durationS, avg_hr: r.avgHr, session_id: null, free_run: false,
    })),
  };
  jest.mocked(supabase.from).mockImplementation(((table: string) => fakeQuery({ data: tables[table] ?? null })) as never);
  const res = await loadPlanData();
  if (!res.ok) throw new Error(res.error);
  mockPlanData = { status: 'ready', data: res.data, reload: jest.fn(async () => {}) };
  return plan;
};

type Node = { props: Record<string, unknown>; children: (Node | string)[] | null };
const nodes = (node: Node | string): (Node | string)[] => (typeof node === 'string' ? [node] : [node, ...(node.children ?? []).flatMap(nodes)]);
const tree = () => {
  const json = screen.toJSON() as unknown as Node | Node[];
  return (Array.isArray(json) ? json : [json]).flatMap(nodes);
};
/** Every text on screen, seen or read by VoiceOver. */
const texts = () => tree().flatMap((n) => (typeof n === 'string' ? [n] : typeof n.props.accessibilityLabel === 'string' ? [n.props.accessibilityLabel] : []));
const expectCleanText = () => {
  const all = texts();
  expect(all.length).toBeGreaterThan(2);
  expect(all.filter((x) => /undefined|null|NaN|Infinity|\{\{|\}\}|\[object|Invalid|^\w+(\.\w+)+$/.test(x))).toEqual([]);
};
const labels = () => tree().flatMap((n) => (typeof n !== 'string' && typeof n.props.accessibilityLabel === 'string' ? [n.props.accessibilityLabel] : []));
/** The paces of a session as the runner must see them: the VDOT of that day, moved by the training block of the week. */
const expectedPaces = ({ session, week }: ReturnType<typeof sessionsOf>[number]) => {
  const paces = pacesForVdot((session.date >= NEW_YEAR ? 52 : 50) + (week.vdot ?? 50) - 50);
  const zones = new Set(session.steps.map((s) => s.zone).filter((z) => z !== 'W' && z !== 'race'));
  return [...zones].map((z) => (z === 'E' ? `${formatMinSec(paces.E.fast)}–${formatPace(paces.E.slow)}` : formatPace(paces[z]))).sort();
};
const shownPaces = () => [...new Set(tree().filter((n): n is string => typeof n === 'string' && /\d:\d\d\/km$/.test(n)))].sort();

const openToday = async (date: IsoDate, clock: readonly [number, number, number] = [9, 0, 0]) => {
  jest.setSystemTime(at(date, ...clock));
  return render(<TodayScreen />);
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

/** Written by hand from a calendar, so a wrong weekday or week number cannot hide in the code that makes it. */
const DAYS: [name: string, date: IsoDate, text: string, week: number][] = [
  ['the first day', START, 'Chủ Nhật 18 tháng 10', 1],
  ['the second day, a new calendar week', '2026-10-19', 'Thứ Hai 19 tháng 10', 2],
  ['London leaves summer time', '2026-10-25', 'Chủ Nhật 25 tháng 10', 2],
  ['New York leaves summer time', '2026-11-01', 'Chủ Nhật 1 tháng 11', 3],
  ['a Monday', '2026-11-16', 'Thứ Hai 16 tháng 11', 6],
  ['a Tuesday', '2026-11-17', 'Thứ Ba 17 tháng 11', 6],
  ['a Wednesday', '2026-11-18', 'Thứ Tư 18 tháng 11', 6],
  ['a Thursday', '2026-11-19', 'Thứ Năm 19 tháng 11', 6],
  ['a Friday', '2026-11-20', 'Thứ Sáu 20 tháng 11', 6],
  ['a Saturday', '2026-11-21', 'Thứ Bảy 21 tháng 11', 6],
  ['a Sunday', '2026-11-22', 'Chủ Nhật 22 tháng 11', 6],
  ['the Monday of the week that crosses the year', '2026-12-28', 'Thứ Hai 28 tháng 12', 12],
  ['31 December', '2026-12-31', 'Thứ Năm 31 tháng 12', 12],
  ['1 January', '2027-01-01', 'Thứ Sáu 1 tháng 1', 12],
  ['the Sunday of the week that crosses the year', '2027-01-03', 'Chủ Nhật 3 tháng 1', 12],
  ['the first Monday of the year', '2027-01-04', 'Thứ Hai 4 tháng 1', 13],
  ['the last day of February', '2027-02-28', 'Chủ Nhật 28 tháng 2', 20],
  ['New York enters summer time', '2027-03-14', 'Chủ Nhật 14 tháng 3', 22],
  ['London enters summer time', '2027-03-28', 'Chủ Nhật 28 tháng 3', 24],
  ['the day before the race', '2027-04-17', 'Thứ Bảy 17 tháng 4', 27],
  ['race day', RACE, 'Chủ Nhật 18 tháng 4', 27],
];

describe.each(PLANS)('%s, 26 weeks across New Year', (_goal, input) => {
  it('is a plan the form accepts', () => expect(validatePlanInput(input)).toEqual([]));

  describe.each(DAYS)('%s (%s)', (_name, date, text, week) => {
    it('Today: the title, the week, the day that is marked, the session and its paces', async () => {
      const plan = await load(input);
      const next = sessionsOf(plan).find(({ session }) => session.date >= date);
      if (!next) throw new Error('no session left');
      const isRest = next.session.date !== date;
      await openToday(date);

      expect(screen.getByRole('header', { name: isRest ? 'Hôm nay nghỉ' : 'Hôm nay' })).toBeOnTheScreen();
      expect(screen.getByRole('header', { name: isRest ? 'Buổi tiếp theo' : 'Bài hôm nay' })).toBeOnTheScreen();
      expect(screen.getByRole('header', { name: new RegExp(`^Tuần ${week} · `) })).toBeOnTheScreen();
      expect(labels().filter((x) => x.startsWith('Hôm nay, '))).toEqual([expect.stringMatching(new RegExp(`^Hôm nay, ${text}, `))]);
      expect(screen.getByText(isRest ? formatDate(next.session.date) : text)).toBeOnTheScreen();
      expect(screen.getAllByText(sessionTitle(next.session, i18n.t)).length).toBeGreaterThan(0);
      expect(shownPaces()).toEqual(next.session.kind === 'race' ? [] : expectedPaces(next));
      expectCleanText();
    });

    it('Plan: only this week and this day are marked, and the list opens at it', async () => {
      const scrollTo = jest.mocked(ScrollView.prototype.scrollTo);
      await load(input);
      jest.setSystemTime(at(date));
      await render(<PlanScreen />);

      expect(labels().filter((x) => x.includes('Tuần này'))).toEqual([expect.stringMatching(new RegExp(`^Tuần ${week}, Tuần này, `))]);
      expect(labels().filter((x) => x.startsWith('Hôm nay, '))).toEqual([expect.stringMatching(new RegExp(`^Hôm nay, ${text}, `))]);
      const outlined = tree().filter((n): n is Node => typeof n !== 'string' && [n.props.style].flat(3).some((x) => (x as { borderColor?: string } | null)?.borderColor === dark.color.accent));
      expect(outlined.map((n) => nodes(n).filter((x) => /^Tuần \d+$/.test(String(x))))).toEqual([[`Tuần ${week}`]]);
      expect(labels().filter((x) => /^Tuần \d+, /.test(x))).toHaveLength(27);
      await fireEvent(screen.getByText(`Tuần ${week}`), 'layout', { nativeEvent: { layout: { x: 0, y: 5000, width: 300, height: 400 } } });
      expect(scrollTo).toHaveBeenCalledTimes(week === 1 ? 0 : 1); // week 1 is already in view
      expectCleanText();
    });

    it('session: the day of the route, its paces, and a result only from race day on', async () => {
      const found = sessionsOf(await load(input)).find(({ session }) => session.date === date);
      mockDate = date;
      jest.setSystemTime(at(date));
      await render(<SessionScreen />);
      if (found) {
        expect(screen.getByText(text)).toBeOnTheScreen();
        expect(screen.getAllByText(sessionTitle(found.session, i18n.t)).length).toBeGreaterThan(0);
        expect(shownPaces()).toEqual(found.session.kind === 'race' ? [] : expectedPaces(found));
      } else expect(screen.getByText('Không có buổi tập trong ngày này')).toBeOnTheScreen();
      expect(screen.queryAllByRole('button', { name: 'Nhập kết quả giải' })).toHaveLength(date === RACE || found?.session.raceSlot ? 1 : 0);
      expectCleanText();
    });
  });

  it('the day before the plan (a runner who flew west): the first session comes next, and no week or day is marked', async () => {
    const [first] = sessionsOf(await load(input));
    const today = await openToday('2026-10-17');
    expect(screen.getByRole('header', { name: 'Hôm nay nghỉ' })).toBeOnTheScreen();
    expect(screen.getByText(formatDate(first.session.date))).toBeOnTheScreen();
    expect(labels().some((x) => x.startsWith('Hôm nay, '))).toBe(false);
    expectCleanText();
    await today.unmount();
    await render(<PlanScreen />);
    expect(labels().filter((x) => /Tuần này|^Hôm nay, /.test(x))).toEqual([]);
    expect(screen.getByLabelText('Thứ Bảy 17 tháng 10, Ngoài giáo án')).toBeOnTheScreen();
    expectCleanText();
  });

  it.each([['2027-04-19', 'the day after the race'], ['2027-05-01', 'two weeks later']])('%s, %s: finished, with a way to a new plan and to the result', async (date) => {
    await load(input);
    const today = await openToday(date);
    expect(screen.getByRole('header', { name: 'Hôm nay' })).toBeOnTheScreen();
    expect(screen.getByText('Giáo án đã kết thúc. Buổi chạy mới sẽ được đồng bộ khi bạn tạo giáo án mới.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Tạo giáo án' })).toBeOnTheScreen();
    expect(screen.queryByText(/^Tuần \d/)).toBeNull();
    expectCleanText();
    await today.unmount();
    const plan = await render(<PlanScreen />);
    expect(labels().filter((x) => /Tuần này|^Hôm nay, /.test(x))).toEqual([]);
    expectCleanText();
    await plan.unmount();
    mockDate = RACE;
    await render(<SessionScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Nhập kết quả giải' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith(`/new-result?date=${RACE}&distance=${input.goal}`);
    expectCleanText();
  });

  it('every day from the start to the race, at odd hours: the right week, day, session and paces', async () => {
    const sessions = sessionsOf(await load(input));
    const wrong: unknown[] = [];
    for (let i = 0; i <= daysBetween(START, RACE); i++) {
      const date = addDays(START, i);
      const clock = CLOCKS[i % CLOCKS.length];
      const next = sessions.find(({ session }) => session.date >= date);
      if (!next) throw new Error('no session left');
      const view = await openToday(date, clock);
      const marked = labels().filter((x) => x.startsWith('Hôm nay, '));
      const seen = {
        title: screen.getAllByRole('header')[0].props.children,
        week: screen.queryAllByText(/^Tuần \d+ · /).map((x) => String(x.props.children).split(' · ')[0]),
        marked: marked.map((x) => x.split(', ')[1]),
        session: screen.queryAllByText(formatDate(next.session.date)).length,
        paces: shownPaces(),
      };
      const expected = {
        title: next.session.date === date ? 'Hôm nay' : 'Hôm nay nghỉ',
        week: [`Tuần ${Math.floor(daysBetween('2026-10-12', date) / 7) + 1}`],
        marked: [formatDate(date)],
        session: 1,
        paces: next.session.kind === 'race' ? [] : expectedPaces(next),
      };
      if (JSON.stringify(seen) !== JSON.stringify(expected)) wrong.push({ date, clock, seen, expected });
      expectCleanText();
      await view.unmount();
    }
    expect(wrong).toEqual([]);
  }, 60_000);
});

describe('the week that crosses the year', () => {
  it('Today shows 28 December to 3 January in order, and adds up the runs of both years', async () => {
    await load(hm, [{ date: '2026-12-31', h: 23, min: 55 }, { date: '2027-01-01', h: 0, min: 5 }, { date: '2027-01-04', h: 0, min: 5 }]);
    await openToday('2027-01-04');
    expect(screen.getByRole('header', { name: /^Tuần 13 · / })).toBeOnTheScreen();
    await screen.unmount();
    await openToday(NEW_YEAR);
    expect(labels().flatMap((x) => /^(?:Hôm nay, )?((?:Thứ \S+|Chủ Nhật) \d+ tháng \d+), /.exec(x)?.[1] ?? [])).toEqual([
      'Thứ Hai 28 tháng 12', 'Thứ Ba 29 tháng 12', 'Thứ Tư 30 tháng 12', 'Thứ Năm 31 tháng 12', 'Thứ Sáu 1 tháng 1', 'Thứ Bảy 2 tháng 1', 'Chủ Nhật 3 tháng 1',
    ]);
    expect(screen.getByText(/^Đã chạy 16\/\d+ km \(\d+%\)$/)).toBeOnTheScreen();
    expect(screen.getAllByText('8 km · 45 phút')).toHaveLength(1); // only the run of 1 January, at 00:05
    expect(screen.getByText(/^00:05 · /)).toBeOnTheScreen();
  });

  it('Plan writes its range across the year', async () => {
    await load(hm);
    jest.setSystemTime(at('2026-12-31', 23, 59, 59));
    await render(<PlanScreen />);
    expect(screen.getByText('28/12 – 03/01')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Tuần 12, Tuần này, Thứ Hai 28 tháng 12 đến Chủ Nhật 3 tháng 1, /)).toBeOnTheScreen();
    expect(screen.getByText('Ngày đua 18/04/2027 · Mục tiêu 1:45:00')).toBeOnTheScreen();
  });

  it('left open over midnight on New Year\'s Eve, Today and Plan move to 1 January when the app comes to the front', async () => {
    await load(hm);
    for (const Screen of [TodayScreen, PlanScreen]) {
      const listen = jest.mocked(AppState.addEventListener); // a mock already, in React Native's own Jest setup
      listen.mockClear();
      jest.setSystemTime(at('2026-12-31', 23, 59, 59));
      const view = await render(<Screen />);
      expect(screen.getByLabelText(/^Hôm nay, Thứ Năm 31 tháng 12, /)).toBeOnTheScreen();
      jest.setSystemTime(at(NEW_YEAR, 0, 0, 1));
      await act(async () => listen.mock.calls.forEach(([, onChange]) => onChange('active')));
      expect(screen.getByLabelText(/^Hôm nay, Thứ Sáu 1 tháng 1, /)).toBeOnTheScreen();
      expect(screen.queryByLabelText(/^Hôm nay, Thứ Năm/)).toBeNull();
      await view.unmount();
    }
  });

  it('29 February is a day like any other', async () => {
    await load({ ...hm, today: '2027-10-31', raceDate: '2028-04-30' });
    await openToday('2028-02-29');
    expect(screen.getByLabelText(/^Hôm nay, Thứ Ba 29 tháng 2, /)).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: /^Tuần 19 · / })).toBeOnTheScreen(); // week 1 is that of Monday 25 October
    expectCleanText();
  });
});

describe('the local day, in any zone and across its clock changes', () => {
  it('every day of 2026 to 2028: from and to ISO, and a run in its first and last minute', () => {
    const wrong: unknown[] = [];
    for (let i = 0; i < 1096; i++) {
      const date = addDays('2026-01-01', i);
      const back = toIsoDate(fromIsoDate(date));
      // The first minute is the one after the day's start: some zones skip midnight itself on a clock change.
      const starts = [fromIsoDate(date).getTime(), fromIsoDate(addDays(date, 1)).getTime() - 60_000];
      const runs = toSyncedRuns(starts.map((startMs) => ({ uuid: 'A', startMs, endMs: startMs + 60_000, durationS: 60, distanceM: 200, avgHr: null }))).map((r) => r.date);
      if ([back, ...runs].some((d) => d !== date)) wrong.push({ date, back, runs });
    }
    expect(wrong).toEqual([]);
  });

  it.each(CLOCKS)('create-plan opened at %i:%i:%i offers a last race day 26 weeks out, not a day off', async (...clock) => {
    await load(hm);
    for (const today of [START, '2026-09-19', '2026-10-25', '2026-11-01']) {
      jest.setSystemTime(at(today, ...clock));
      const view = await render(<CreatePlanScreen />);
      const { selection, range } = screen.getByTestId('race-date').props;
      expect([toIsoDate(new Date(range.start)), toIsoDate(new Date(selection)), toIsoDate(new Date(range.end))]).toEqual([today, addDays(today, 126), addDays(today, 182)]);
      await view.unmount();
    }
  });
});
