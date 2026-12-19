import { formatPace, generatePlan, pacesForVdot, type Plan, type PlanInput } from '@paceplan/core';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ScrollView } from 'react-native';

import { planData } from '@/data/testData';
import { formatDate } from '@/i18n/formatDate';

import SessionScreen from '../SessionScreen';

const mockRouter = { navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
let mockDate: string;
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({ date: mockDate }) }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));

const fm: PlanInput = {
  goal: 'FM', today: '2026-12-16', raceDate: '2027-04-21', goalTimeS: 14400, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22,
  vdot: 50, consistentWeeks: '6+', fastWorkouts6w: true, fmPlan: '2Q',
};
const EMPTY = 'Không có buổi tập trong ngày này';
const load = (input: PlanInput = fm): Plan => {
  const plan = generatePlan(input);
  mockPlanData = { status: 'ready', data: planData({ vdot: 50, active: { id: 1, input, plan, sessionIds: {} } }), reload: jest.fn(async () => {}) };
  return plan;
};
const close = () => fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));

beforeEach(() => jest.clearAllMocks());

describe('SessionScreen', () => {
  it('a 2Q session of week 1 shows paces at VDOT − 2', async () => {
    const week = load().weeks.find((w) => w.index === 1);
    const session = week?.sessions.find((s) => s.steps.some((step) => step.zone === 'T'));
    if (!week || !session) throw new Error('no T session in week 1');
    expect(week.vdot).toBe(48);
    mockDate = session.date;
    await render(<SessionScreen />);
    expect(screen.getByRole('header', { name: 'Buổi tập' })).toBeOnTheScreen();
    expect(screen.getByText(formatDate(session.date))).toBeOnTheScreen();
    expect(screen.getAllByText(formatPace(pacesForVdot(48).T)).length).toBeGreaterThan(0);
    expect(screen.queryByText(formatPace(pacesForVdot(50).T))).toBeNull();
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
    const toggle = () => screen.getByRole('button', { name: 'Lời khuyên cho buổi này' });
    expect(toggle()).toBeCollapsed();
    expect(screen.queryByText(/Nặng nhưng vẫn kiểm soát được/)).toBeNull();
    await fireEvent.press(toggle());
    expect(toggle()).toBeExpanded();
    expect(screen.getByText(/Nặng nhưng vẫn kiểm soát được/)).toBeOnTheScreen();
    await fireEvent.press(toggle());
    expect(screen.queryByText(/Nặng nhưng vẫn kiểm soát được/)).toBeNull();
  });

  it('scrolls to the advice when it opens, and only then', async () => {
    const scrollToEnd = jest.mocked(ScrollView.prototype.scrollToEnd);
    const session = load().weeks.flatMap((w) => w.sessions)[0];
    mockDate = session.date;
    await render(<SessionScreen />);
    const grow = () => fireEvent(screen.getByTestId('session-scroll'), 'contentSizeChange', 400, 1500);
    await grow();
    expect(scrollToEnd).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Lời khuyên cho buổi này' }));
    await grow();
    expect(scrollToEnd).toHaveBeenCalledTimes(1);
  });

  it('race day has no advice', async () => {
    load();
    mockDate = fm.raceDate;
    await render(<SessionScreen />);
    expect(screen.getByRole('header', { name: /Ngày đua/ })).toBeOnTheScreen();
    expect(screen.getAllByText(/km$/)).toHaveLength(1); // not again as a line
    expect(screen.queryByRole('button', { name: 'Lời khuyên cho buổi này' })).toBeNull();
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

describe('SessionScreen: "Nhập kết quả"', () => {
  const ENTER = 'Nhập kết quả';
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
