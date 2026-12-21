import { generatePlan, type PlanInput, type RunLog } from '@paceplan/core';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { sessionTitle } from '@/components';
import { planData, runLog } from '@/data/testData';
import i18n from '@/i18n';
import { formatDate } from '@/i18n/formatDate';

import RunScreen from '../RunScreen';

const mockRouter = { navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({ id: 'run' }) }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));

const input: PlanInput = {
  goal: 'HM', today: '2026-12-16', raceDate: '2027-04-21', goalTimeS: 6300, runsPerWeek: 5, longRunDay: 6, currentKmPerWeek: 60, longestRunKm: 22,
  vdot: 50, consistentWeeks: '6+',
};
const plan = generatePlan(input);
const session = plan.weeks[0].sessions[0];
const ID = 7;
const open = (...runs: Partial<RunLog>[]) => {
  const data = planData({ vdot: 50, runs: runs.map((r) => runLog({ date: session.date, ...r })), active: { id: 1, input, plan, sessionIds: { [session.date]: ID } } });
  mockPlanData = { status: 'ready', data, reload: jest.fn(async () => {}) };
  return render(<RunScreen />);
};
const sessionRow = () => screen.getByRole('button', { name: new RegExp(`^${sessionTitle(session, i18n.t)}`) });

beforeEach(() => jest.clearAllMocks());

describe('RunScreen', () => {
  it('shows the figures of the run in the route', async () => {
    await open({ uuid: 'other', distanceM: 3000 }, { distanceM: 5213, durationS: 1732 });
    expect(screen.getByRole('header', { name: 'Buổi chạy' })).toBeOnTheScreen();
    expect(screen.getByText(formatDate(session.date))).toBeOnTheScreen();
    for (const [spoken, value] of [
      ['Giờ bắt đầu, 06:12', '06:12'],
      ['Quãng đường, 5,21 km', '5,21 km'],
      ['Thời gian, 28 phút 52 giây', '28 phút 52 giây'],
      ['Pace trung bình, 5 phút 32 giây mỗi km', '5:32/km'],
      ['Nhịp tim trung bình, 148', '148'],
    ]) {
      expect(screen.getByLabelText(spoken)).toBeOnTheScreen();
      expect(screen.getByText(value)).toBeOnTheScreen();
    }
  });

  it('without a heart rate it has no such row', async () => {
    await open({ avgHr: null });
    expect(screen.getByText('45 phút')).toBeOnTheScreen(); // and no "0 giây"
    expect(screen.queryByText('Nhịp tim trung bình')).toBeNull();
  });

  it.each([
    ['matched', ID, 'Đã ghép với buổi chạy này'],
    ['not matched', null, 'Chưa ghép. Mở bài tập để ghép.'],
  ])('%s: says so, and the row opens the session, where the run is chosen', async (_n, sessionId, text) => {
    await open({ sessionId });
    expect(screen.getByText(text)).toBeOnTheScreen();
    await fireEvent.press(sessionRow());
    expect(mockRouter.navigate).toHaveBeenCalledWith(`/session/${session.date}`);
  });

  it.each([
    ['a day with a session', session.date],
    ['a rest day of this plan', '2026-12-01'],
  ])("tied to a session of an earlier plan, on %s: says so, and there is nothing to open (B7)", async (_n, date) => {
    await open({ sessionId: 999, date });
    expect(screen.getByText('Bài tập trong ngày')).toBeOnTheScreen();
    expect(screen.getByText('Đã ghép với một bài tập của giáo án trước')).toBeOnTheScreen();
    expect(screen.queryByText('Chưa ghép. Mở bài tập để ghép.')).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(1); // "Đóng"
  });

  it('on a day without a session there is no session row', async () => {
    await open({ date: '2026-12-01' });
    expect(screen.getByText('8,2 km')).toBeOnTheScreen();
    expect(screen.queryByText('Bài tập trong ngày')).toBeNull();
  });

  it('a run that is gone says so; "Đóng" goes back, or to Today when opened from a link', async () => {
    await open({ uuid: 'other' });
    expect(screen.getByText('Không tìm thấy buổi chạy này')).toBeOnTheScreen();
    expect(screen.queryByText('Quãng đường')).toBeNull();
    const close = () => fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
    await close();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    mockRouter.canGoBack.mockReturnValueOnce(false);
    await close();
    expect(mockRouter.replace).toHaveBeenCalledWith('/today');
  });

  it('loading, then a failed load with a retry', async () => {
    mockPlanData = { status: 'loading', data: null, reload: jest.fn(async () => {}) };
    const view = await render(<RunScreen />);
    expect(screen.getByText('Đang tải…')).toBeOnTheScreen();
    expect(screen.queryByText('Không tìm thấy buổi chạy này')).toBeNull();
    mockPlanData = { ...mockPlanData, status: 'error' };
    await view.rerender(<RunScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1);
  });
});
