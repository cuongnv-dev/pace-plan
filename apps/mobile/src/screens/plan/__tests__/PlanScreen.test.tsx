import { addDays, daysBetween, generatePlan, mondayWeeks, type Plan, type PlanInput } from '@paceplan/core';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ScrollView } from 'react-native';

import { formatDate } from '@/i18n/formatDate';

import PlanScreen from '../PlanScreen';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
const mockRouter = { navigate: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));

const hm: PlanInput = {
  goal: 'HM', today: '2026-12-16', raceDate: '2027-04-21', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22,
  vdot: 50, consistentWeeks: '6+',
};
const fm: PlanInput = { ...hm, goal: 'FM', goalTimeS: 14400, fastWorkouts6w: true, fmPlan: '2Q' };

const goTo = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  jest.setSystemTime(new Date(y, m - 1, d, 9));
};
const load = (input: PlanInput, id = 1): Plan => {
  const plan = generatePlan(input);
  mockPlanData = { status: 'ready', data: { vdot: input.vdot, active: { id, input, plan, sessionIds: {} }, profile: null }, reload: jest.fn(async () => {}) };
  return plan;
};
const scrollTo = jest.mocked(ScrollView.prototype.scrollTo);
/** The number of the calendar week of `date`: hm starts in the week of Monday 14/12. */
const weekOf = (date: string) => Math.floor(daysBetween('2026-12-14', date) / 7) + 1;
/** iOS reports where the week's card is. */
const layout = (week: number, y: number) => fireEvent(screen.getByText(`Tuần ${week}`), 'layout', { nativeEvent: { layout: { x: 0, y, width: 300, height: 400 } } });

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  goTo(hm.today);
});
afterEach(() => jest.useRealTimers());

describe('PlanScreen', () => {
  it('shows the summary and every week', async () => {
    const plan = load(fm);
    await render(<PlanScreen />);
    expect(screen.getByRole('header', { name: 'Giáo án' })).toBeOnTheScreen();
    expect(screen.getByText('Marathon · Hai buổi chính mỗi tuần')).toBeOnTheScreen();
    expect(screen.getByText('Ngày đua 21/04/2027 · Mục tiêu 4:00:00')).toBeOnTheScreen();
    for (const { index } of mondayWeeks(plan)) expect(screen.getByText(`Tuần ${index}`)).toBeOnTheScreen();
    expect(screen.queryByText('Không có buổi chạy')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tạo giáo án' })).toBeNull();
  });

  it('tapping a session opens its day; a rest day is no button', async () => {
    const days = load(hm).weeks.flatMap((w) => w.sessions);
    const i = days.findIndex((s, n) => days[n + 1] && days[n + 1].date !== addDays(s.date, 1));
    await render(<PlanScreen />);
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`${formatDate(days[i].date)}, `) }));
    expect(mockRouter.navigate).toHaveBeenCalledWith(`/session/${days[i].date}`);
    mockRouter.navigate.mockClear();
    const rest = screen.getByLabelText(`${formatDate(addDays(days[i].date, 1))}, Nghỉ`);
    expect(rest).not.toHaveProp('accessibilityRole', 'button');
    await fireEvent.press(rest);
    expect(mockRouter.navigate).not.toHaveBeenCalled();
  });

  it('a week with no session says so (D5d)', async () => {
    const plan = load({ ...fm, raceDate: addDays(fm.today, 84), currentKmPerWeek: 20, longestRunKm: 5, vdot: 70 });
    await render(<PlanScreen />);
    expect(screen.getAllByText('Không có buổi chạy')).toHaveLength(mondayWeeks(plan).filter((w) => !w.sessions.length).length);
  });

  it('scrolls the current week into view once, without an animation', async () => {
    const plan = load(hm);
    const week = plan.weeks[5];
    goTo(addDays(week.start, 2));
    const view = await render(<PlanScreen />);
    await layout(weekOf(addDays(week.start, 2)), 2400);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: 2384, animated: false }); // a gap of space.md above the card
    await view.rerender(<PlanScreen />);
    await layout(weekOf(addDays(week.start, 2)), 2500);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('a second plan scrolls to its own current week: the tab stays mounted', async () => {
    const week = load(hm).weeks[5];
    goTo(addDays(week.start, 2));
    const view = await render(<PlanScreen />);
    await layout(weekOf(addDays(week.start, 2)), 2400);
    load({ ...hm, currentKmPerWeek: 50 }, 2); // same dates, so the same week is the current one
    await view.rerender(<PlanScreen />);
    await layout(weekOf(addDays(week.start, 2)), 2300);
    expect(scrollTo).toHaveBeenCalledTimes(2);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 2284, animated: false });
  });

  it('loaded again after an error, it scrolls again: the list is a new one', async () => {
    const week = load(hm).weeks[5];
    goTo(addDays(week.start, 2));
    const ready = mockPlanData;
    const view = await render(<PlanScreen />);
    await layout(weekOf(addDays(week.start, 2)), 2400);
    mockPlanData = { ...ready, status: 'error', data: null };
    await view.rerender(<PlanScreen />);
    mockPlanData = ready;
    await view.rerender(<PlanScreen />);
    await layout(weekOf(addDays(week.start, 2)), 2400);
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  it('stays at the top, summary in view, when the first week is the current one', async () => {
    load(hm);
    await render(<PlanScreen />);
    await layout(1, 200);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('no plan: offers to create one', async () => {
    load(hm);
    mockPlanData.data = { vdot: 50, active: null, profile: null };
    await render(<PlanScreen />);
    expect(screen.getByText('Chưa có giáo án')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tạo giáo án' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/create-plan');
  });

  it('loading, then a failed load with a retry', async () => {
    mockPlanData = { status: 'loading', data: null, reload: jest.fn(async () => {}) };
    const view = await render(<PlanScreen />);
    expect(screen.getByText('Đang tải…')).toBeOnTheScreen();
    mockPlanData = { ...mockPlanData, status: 'error' };
    await view.rerender(<PlanScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1);
  });
});
