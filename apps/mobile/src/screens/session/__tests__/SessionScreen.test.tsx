import { formatPace, generatePlan, pacesForVdot, type Plan, type PlanInput, type RunLog } from '@paceplan/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { ScrollView } from 'react-native';

import { isStrides } from '@/components';
import { linkRuns } from '@/data/runsApi';
import { planData, runLog } from '@/data/testData';
import { formatDate } from '@/i18n/formatDate';
import { track } from '@/monitoring/analytics';

import SessionScreen from '../SessionScreen';

const mockRouter = { navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
let mockDate: string;
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({ date: mockDate }) }));
jest.mock('@/auth/SessionProvider', () => ({ useSession: () => ({ session: { user: { id: 'u1' } } }) }));
jest.mock('@/data/runsApi', () => ({ linkRuns: jest.fn() }));
jest.mock('@/monitoring/analytics', () => ({ track: jest.fn() }));
const link = jest.mocked(linkRuns);
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));
let mockSyncing = false;
jest.mock('@/data/HealthSyncProvider', () => ({ useHealthSync: () => ({ syncing: mockSyncing }) }));

const fm: PlanInput = {
  goal: 'FM', today: '2026-12-16', raceDate: '2027-04-21', goalTimeS: 14400, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22,
  vdot: 50, consistentWeeks: '6+', fastWorkouts6w: true, fmPlan: '2Q',
};
const EMPTY = 'Không có bài tập trong ngày này';
const HEAT = 'Trên 28°C, chạy theo cảm giác, không theo pace.';
const load = (input: PlanInput = fm): Plan => {
  const plan = generatePlan(input);
  mockPlanData = { status: 'ready', data: planData({ vdot: 50, active: { id: 1, input, plan, sessionIds: {} } }), reload: jest.fn(async () => {}) };
  return plan;
};
const close = () => fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));

beforeEach(() => {
  jest.clearAllMocks();
  mockSyncing = false;
});

describe('SessionScreen', () => {
  it('a 2Q session of week 1 shows paces at VDOT − 2', async () => {
    const week = load().weeks.find((w) => w.index === 1);
    const session = week?.sessions.find((s) => s.steps.some((step) => step.zone === 'T'));
    if (!week || !session) throw new Error('no T session in week 1');
    expect(week.vdot).toBe(48);
    mockDate = session.date;
    await render(<SessionScreen />);
    expect(screen.getByRole('header', { name: 'Bài tập' })).toBeOnTheScreen();
    expect(screen.getByText(formatDate(session.date))).toBeOnTheScreen();
    expect(screen.getAllByText(formatPace(pacesForVdot(48).T)).length).toBeGreaterThan(0);
    expect(screen.queryByText(formatPace(pacesForVdot(50).T))).toBeNull();
    expect(screen.getByText(HEAT)).toBeOnTheScreen();
    expect(screen.queryByText(EMPTY)).toBeNull();
  });

  it('a past session keeps the paces of the VDOT in force on its day, not the newer one', async () => {
    jest.useFakeTimers().setSystemTime(new Date(2027, 2, 1));
    const plan = load();
    const sessions = plan.weeks.flatMap((w) => w.sessions);
    const i = sessions.findIndex((s) => s.steps.some((step) => step.zone === 'T'));
    const week = plan.weeks.find((w) => w.sessions.includes(sessions[i]));
    if (i < 0 || !week) throw new Error('no T session');
    const appliedOn = sessions[i + 1].date; // a newer VDOT that starts after the session
    mockPlanData.data = planData({
      vdot: 54,
      active: { id: 1, input: fm, plan, sessionIds: {} },
      vdotHistory: [
        { id: 2, vdot: 54, appliedOn, result: null },
        { id: 1, vdot: 50, appliedOn: '2026-01-01', result: null },
      ],
    });
    mockDate = sessions[i].date;
    await render(<SessionScreen />);
    expect(screen.getAllByText(formatPace(pacesForVdot(week.vdot ?? 50).T)).length).toBeGreaterThan(0);
    expect(screen.queryByText(formatPace(pacesForVdot((week.vdot ?? 50) + 4).T))).toBeNull();
    jest.useRealTimers();
  });

  it('the advice stays closed until it is opened, and closes again', async () => {
    const session = load().weeks.flatMap((w) => w.sessions).find((s) => s.steps.some((step) => step.zone === 'T'));
    if (!session) throw new Error('no T session');
    mockDate = session.date;
    await render(<SessionScreen />);
    const toggle = () => screen.getByRole('button', { name: 'Lời khuyên cho bài này' });
    expect(toggle()).toHaveAccessibilityValue({ text: 'đang đóng' });
    expect(screen.queryByText(/Nặng nhưng vẫn kiểm soát được/)).toBeNull();
    await fireEvent.press(toggle());
    expect(toggle()).toHaveAccessibilityValue({ text: 'đang mở' });
    expect(screen.getByText(/Nặng nhưng vẫn kiểm soát được/)).toBeOnTheScreen();
    await fireEvent.press(toggle());
    expect(screen.queryByText(/Nặng nhưng vẫn kiểm soát được/)).toBeNull();
  });

  it('says the seconds of the strides advice as a range in words', async () => {
    const session = load().weeks.flatMap((w) => w.sessions).find((s) => s.steps.some(isStrides));
    if (!session) throw new Error('no strides');
    mockDate = session.date;
    await render(<SessionScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Lời khuyên cho bài này' }));
    expect(screen.getByLabelText('Strides. Nhanh, nhẹ và thả lỏng, 10 đến 20 giây mỗi lần.')).toHaveTextContent(/10–20 giây/);
  });

  it('scrolls to the advice when it opens, and only then', async () => {
    const scrollToEnd = jest.mocked(ScrollView.prototype.scrollToEnd);
    const session = load().weeks.flatMap((w) => w.sessions)[0];
    mockDate = session.date;
    await render(<SessionScreen />);
    const grow = () => fireEvent(screen.getByTestId('session-scroll'), 'contentSizeChange', 400, 1500);
    await grow();
    expect(scrollToEnd).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Lời khuyên cho bài này' }));
    await grow();
    expect(scrollToEnd).toHaveBeenCalledTimes(1);
    await grow(); // the list of runs above it changed: the runner stays where they are
    expect(scrollToEnd).toHaveBeenCalledTimes(1);
  });

  it('race day has no advice', async () => {
    load();
    mockDate = fm.raceDate;
    await render(<SessionScreen />);
    expect(screen.getByRole('header', { name: /Ngày đua/ })).toBeOnTheScreen();
    expect(screen.getAllByText(/km$/)).toHaveLength(1); // not again as a line
    expect(screen.queryByRole('button', { name: 'Lời khuyên cho bài này' })).toBeNull();
  });

  it.each([
    ['a date outside the plan', '2028-01-01', () => {}],
    ['a param that is no date', 'abc', () => {}],
    ['no plan', '2027-01-01', () => (mockPlanData.data = planData({ vdot: 50 }))],
  ])('%s shows the empty message and can be closed', async (_n, date, setUp) => {
    load();
    setUp();
    mockDate = date;
    await render(<SessionScreen />);
    expect(screen.getByText(EMPTY)).toBeOnTheScreen();
    expect(screen.queryByText(HEAT)).toBeNull();
    await close();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('opened from a link, with nothing to go back to, "Đóng" goes to the plan', async () => {
    load();
    mockDate = fm.raceDate;
    mockRouter.canGoBack.mockReturnValueOnce(false);
    await render(<SessionScreen />);
    await close();
    expect(mockRouter.replace).toHaveBeenCalledWith('/plan');
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('loading, then a failed load with a retry; it can always be closed', async () => {
    mockDate = fm.raceDate;
    mockPlanData = { status: 'loading', data: null, reload: jest.fn(async () => {}) };
    const view = await render(<SessionScreen />);
    expect(screen.getByText('Đang tải…')).toBeOnTheScreen();
    expect(screen.queryByText(EMPTY)).toBeNull();
    mockPlanData = { ...mockPlanData, status: 'error' };
    await view.rerender(<SessionScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Đóng' })).toBeOnTheScreen();
  });
});

describe('SessionScreen: "Nhập kết quả giải"', () => {
  const ENTER = 'Nhập kết quả giải';
  const openOn = async (date: string, todayOffset: number) => {
    const [y, m, d] = date.split('-').map(Number);
    jest.setSystemTime(new Date(y, m - 1, d + todayOffset, 0, 30)); // just after local midnight: still the day before in UTC
    mockDate = date;
    await render(<SessionScreen />);
  };
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    ['on race day', 'FM', 0],
    ['after race day', 'HM', 3],
  ] as const)('%s it opens the form with the race', async (_name, goal, offset) => {
    load({ ...fm, goal });
    await openOn(fm.raceDate, offset);
    await fireEvent.press(screen.getByRole('button', { name: ENTER }));
    expect(mockRouter.navigate).toHaveBeenCalledWith(`/new-result?date=${fm.raceDate}&distance=${goal}`);
  });

  it('is not there the day before the race', async () => {
    load();
    await openOn(fm.raceDate, -1);
    expect(screen.queryByRole('button', { name: ENTER })).toBeNull();
  });

  it('a session a race may replace has it from its day on, with no distance', async () => {
    const slot = load({ ...fm, fmPlan: 'basic' }).weeks.flatMap((w) => w.sessions).find((s) => s.raceSlot);
    if (!slot) throw new Error('no race slot');
    await openOn(slot.date, -1);
    expect(screen.queryByRole('button', { name: ENTER })).toBeNull();
    await screen.unmount();
    await openOn(slot.date, 0);
    await fireEvent.press(screen.getByRole('button', { name: ENTER }));
    expect(mockRouter.navigate).toHaveBeenCalledWith(`/new-result?date=${slot.date}`);
  });

  it('a past easy session never has it', async () => {
    const easy = load().weeks.flatMap((w) => w.sessions).find((s) => s.kind === 'easy');
    if (!easy) throw new Error('no easy session');
    await openOn(easy.date, 5);
    expect(screen.queryByRole('button', { name: ENTER })).toBeNull();
  });
});

describe('SessionScreen: "Buổi chạy trong ngày"', () => {
  const ID = 7;
  const MATCHED = 'Đã ghép với bài này';
  const PICK = 'Chạm vào buổi chạy bạn muốn tính cho bài tập này.';
  const FAILED = 'Không lưu được. Thử lại nhé.';
  const title = () => screen.queryByRole('header', { name: 'Buổi chạy trong ngày' });
  const row = (km: number) => screen.getByRole('button', { name: new RegExp(`^${km} km, `) });
  const state = (km: number) => [row(km).props.accessibilityState.selected, within(row(km)).queryByText(new RegExp(MATCHED)) !== null];
  let stored: RunLog[];

  /** Runs on the first session's day; a write that works is in the data after the reload, as with the real server. */
  const open = async (runs: Partial<RunLog>[], tiedByApp: string[] = []) => {
    const plan = load();
    const [session, next] = plan.weeks.flatMap((w) => w.sessions);
    mockDate = session.date;
    stored = runs.map((r) => runLog({ date: session.date, ...r }));
    const data = () => planData({ vdot: 50, runs: stored, tiedByApp, active: { id: 1, input: fm, plan, sessionIds: { [session.date]: ID, [next.date]: 8 } } });
    mockPlanData = { status: 'ready', data: data(), reload: jest.fn(async () => void (mockPlanData = { ...mockPlanData, data: data() })) };
    link.mockImplementation(async (_userId, rows) => {
      stored = stored.map((r) => rows.find((x) => x.uuid === r.uuid) ?? r);
      return { ok: true };
    });
    return render(<SessionScreen />);
  };

  it('lists the runs of the day and says which one is matched', async () => {
    await open([{ uuid: 'a', distanceM: 8000, sessionId: ID }, { uuid: 'b', distanceM: 3000 }, { uuid: 'c', distanceM: 5000, date: '2027-01-30' }]);
    expect(title()).toBeOnTheScreen();
    expect(state(8)).toEqual([true, true]);
    expect(state(3)).toEqual([false, false]);
    expect(row(8)).toHaveAccessibleName(/Đã ghép với bài này$/);
    expect(screen.queryByText(/^5 km/)).toBeNull();
  });

  it.each<[string, Partial<RunLog>[], boolean]>([
    ['two runs, none matched', [{ uuid: 'a' }, { uuid: 'b' }], true],
    ['one of them matched', [{ uuid: 'a', sessionId: ID }, { uuid: 'b' }], false],
    ['only a run that cannot be picked', [{ uuid: 'a', sessionId: 999 }], false],
  ])('%s: says to pick one: %#', async (_n, runs, says) => {
    await open(runs);
    expect(screen.queryByText(PICK) !== null).toBe(says); // A14
  });

  it('a tap on another run moves the match; on the matched one it releases it; a released run can be matched again', async () => {
    await open([{ uuid: 'a', distanceM: 8000, sessionId: ID }, { uuid: 'b', distanceM: 3000 }]);
    const [a, b] = stored;
    await fireEvent.press(row(3));
    const freeA = { ...a, sessionId: null, freeRun: false }; // swapped out, not released: only a tap on the tied run does that
    expect(link).toHaveBeenLastCalledWith('u1', [freeA, { ...b, sessionId: ID, freeRun: false }]);
    expect([state(8), state(3)]).toEqual([[false, false], [true, true]]);
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('session_matched');

    await fireEvent.press(row(3));
    expect(link).toHaveBeenLastCalledWith('u1', [{ ...b, sessionId: null, freeRun: true }]);
    expect([state(8), state(3)]).toEqual([[false, false], [false, false]]);
    expect(track).toHaveBeenCalledTimes(1); // a release is no match

    await fireEvent.press(row(8));
    expect(link).toHaveBeenLastCalledWith('u1', [{ ...a, sessionId: ID, freeRun: false }]);
    expect(state(8)).toEqual([true, true]);
    expect(track).toHaveBeenCalledTimes(2);
  });

  it('"Xem chi tiết" beside a run opens it and changes no answer, also while no choice is taken', async () => {
    mockSyncing = true;
    await open([{ uuid: 'a', distanceM: 8000, sessionId: ID }, { uuid: 'b', distanceM: 3000, startedAt: new Date(2026, 11, 16, 18, 5).toISOString() }]);
    expect(screen.getAllByText('Xem chi tiết')).toHaveLength(2);
    await fireEvent.press(screen.getByRole('link', { name: 'Xem chi tiết buổi chạy lúc 18:05' }));
    expect(mockRouter.navigate.mock.calls).toEqual([['/run/b']]);
    expect(link).not.toHaveBeenCalled();
  });

  it('a day without a session lists all its runs, those of an earlier plan too; a tap opens one (B46)', async () => {
    const plan = load();
    const days = new Set(plan.weeks.flatMap((w) => w.sessions).map((s) => s.date));
    const rest = Array.from({ length: 14 }, (_, i) => `2027-01-${10 + i}`).find((d) => !days.has(d)) ?? '';
    mockDate = rest;
    mockSyncing = true; // nothing to choose here, so a sync closes nothing
    const runs = [runLog({ uuid: 'a', date: rest, distanceM: 8000, sessionId: 999 }), runLog({ uuid: 'b', date: rest, distanceM: 3000 }), runLog({ uuid: 'c' })];
    mockPlanData.data = planData({ vdot: 50, runs, active: { id: 1, input: fm, plan, sessionIds: { [plan.weeks[1].sessions[0].date]: 8 } } });
    await render(<SessionScreen />);
    expect(screen.getByRole('header', { name: 'Buổi chạy' })).toBeOnTheScreen();
    expect(screen.getByText(formatDate(rest))).toBeOnTheScreen();
    expect(screen.queryByText(EMPTY)).toBeNull();
    expect(screen.queryByText('Xem chi tiết')).toBeNull();
    expect(screen.queryByText(PICK)).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(3); // the two runs and "Đóng"
    await fireEvent.press(row(8));
    expect(mockRouter.navigate.mock.calls).toEqual([['/run/a']]);
    expect(link).not.toHaveBeenCalled();
  });

  it('during a sync a tap does nothing: the sync may just have deleted the run', async () => {
    mockSyncing = true;
    const view = await open([{ uuid: 'a', distanceM: 8000 }]);
    expect(row(8)).toBeDisabled();
    await fireEvent.press(row(8));
    expect(link).not.toHaveBeenCalled();
    mockSyncing = false;
    await view.rerender(<SessionScreen />);
    await fireEvent.press(row(8));
    expect(link).toHaveBeenCalledTimes(1);
  });

  it("a run the runner picked for an earlier plan's session is listed and opens, but is not offered and not changed (spec 7.2)", async () => {
    await open([{ uuid: 'old', distanceM: 8000, sessionId: 999 }, { uuid: 'b', distanceM: 3000 }]);
    expect(screen.queryByRole('button', { name: /^8 km, / })).toBeNull();
    const old = screen.getByLabelText(/^8 km, .*, Đã ghép với một bài tập của giáo án trước$/);
    expect(within(old).getByText(/ Đã ghép với một bài tập của giáo án trước$/)).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByText('Xem chi tiết')[0]);
    expect(mockRouter.navigate.mock.calls).toEqual([['/run/old']]);
    await fireEvent.press(old);
    expect(link).not.toHaveBeenCalled();
    await fireEvent.press(row(3));
    expect(link).toHaveBeenCalledWith('u1', [{ ...stored[1], sessionId: ID }]);
  });

  it("a run the app tied to an earlier plan's race says so and can be picked", async () => {
    await open([{ uuid: 'race', distanceM: 21100, sessionId: 999 }], ['race']);
    const race = screen.getByRole('button', { name: /^21,1 km, .*, Đã ghép với một bài tập của giáo án trước$/ });
    expect(race.props.accessibilityState.selected).toBe(false);
    expect(screen.getByText('Xem chi tiết')).toBeOnTheScreen();
    await fireEvent.press(race);
    expect(link).toHaveBeenCalledWith('u1', [{ ...runLog({ uuid: 'race', distanceM: 21100, date: mockDate }), sessionId: ID, freeRun: false }]);
    expect(screen.getByRole('button', { name: /^21,1 km, .*, Đã ghép với bài này$/ }).props.accessibilityState.selected).toBe(true);
  });

  it('no runs that day: no section', async () => {
    await open([]);
    expect(screen.getByRole('header', { name: 'Bài tập' })).toBeOnTheScreen();
    expect(title()).toBeNull();
  });

  it('a save the server refused loads the data again, so the next tap starts from what is stored', async () => {
    await open([{ uuid: 'a', distanceM: 8000 }, { uuid: 'b', distanceM: 3000 }]);
    const [a, b] = stored;
    // The first match was stored but its answer got lost; the session then refuses a second run.
    link.mockImplementationOnce(async () => {
      stored = [{ ...a, sessionId: ID }, b];
      return { ok: false, error: 'network' };
    });
    const { reload } = mockPlanData;
    await fireEvent.press(row(8));
    expect(screen.getByText('Không có kết nối mạng. Kiểm tra mạng rồi thử lại.')).toBeOnTheScreen();
    expect(reload).not.toHaveBeenCalled(); // without a network it would only keep the runner waiting
    link.mockResolvedValueOnce({ ok: false, error: 'failed' });
    await fireEvent.press(row(3));
    expect(screen.getByText(FAILED)).toBeOnTheScreen();
    expect(state(8)).toEqual([true, true]);
    await fireEvent.press(row(3));
    expect(link).toHaveBeenLastCalledWith('u1', [{ ...a, sessionId: null, freeRun: false }, { ...b, sessionId: ID }]);
    expect(state(3)).toEqual([true, true]);
    expect(screen.queryByText(FAILED)).toBeNull();
    // Neither the refused save nor the match lets a failed reload take the plan off the screen.
    expect(reload.mock.calls).toEqual([[{ saved: false }], [{ saved: false }]]);
  });

  it('closed while it saves: the data is still loaded again', async () => {
    await open([{ distanceM: 8000 }]);
    let finish = () => {};
    link.mockReturnValueOnce(new Promise((resolve) => (finish = () => resolve({ ok: true }))));
    const target = row(8);
    await act(async () => void fireEvent.press(target));
    expect(row(8)).toBeDisabled();
    const { reload } = mockPlanData;
    await screen.unmount();
    expect(reload).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
