import { formatPace, generatePlan, pacesForVdot, type Plan, type PlanInput } from '@paceplan/core';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ScrollView } from 'react-native';

import { planData } from '@/data/testData';
import { formatDate } from '@/i18n/formatDate';

import SessionScreen from '../SessionScreen';

const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
let mockDate: string;
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({ date: mockDate }) }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));

const fm: PlanInput = {
  goal: 'FM', today: '2026-12-16', raceDate: '2027-04-21', goalTimeS: 14400, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22,
  vdot: 50, consistentWeeks: '6+', fastWorkouts6w: true, fmPlan: '2Q',
};
const EMPTY = 'Không có buổi tập ngày này';
const load = (): Plan => {
  const plan = generatePlan(fm);
  mockPlanData = { status: 'ready', data: planData({ vdot: 50, active: { id: 1, input: fm, plan } }), reload: jest.fn(async () => {}) };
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
