import { generatePlan, type PlanInput } from '@paceplan/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Alert } from 'react-native';

import { planData, runLog } from '@/data/testData';

import AppleHealthScreen from '../AppleHealthScreen';

const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));
const actions = { connect: jest.fn(async () => {}), later: jest.fn(), stop: jest.fn(), syncNow: jest.fn(async () => {}) };
let mockHealth: object;
jest.mock('@/data/HealthSyncProvider', () => ({ useHealthSync: () => mockHealth }));
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

const CONSENT =
  'PacePlan đọc các buổi chạy từ ngày đầu giáo án: quãng đường, thời gian, giờ bắt đầu, giờ kết thúc và nhịp tim trung bình. Dữ liệu được lưu trên máy chủ của PacePlan tại Sydney, Úc, chỉ để đối chiếu với giáo án. PacePlan không ghi gì vào Apple Health.';
const NO_RUNS =
  'Chưa thấy buổi chạy nào từ Thứ Hai 4 tháng 1, ngày đầu giáo án. Nếu bạn đã chạy từ ngày đó, hãy kiểm tra Cài đặt > Quyền riêng tư & Bảo mật > Sức khỏe > PacePlan và bật tất cả các mục.';
const EMPTY =
  'Lần đồng bộ này không thấy buổi chạy nào trong Apple Health. Hãy kiểm tra Cài đặt > Quyền riêng tư & Bảo mật > Sức khỏe > PacePlan.';
const FINISHED = 'Giáo án đã kết thúc. Buổi chạy mới sẽ được đồng bộ khi bạn tạo giáo án mới.';
const NO_PLAN = 'Đồng bộ sẽ bắt đầu khi bạn có giáo án.';
const LAST_SYNC = 'Đồng bộ lần cuối: 06:52, Thứ Hai 4 tháng 1';

const input: PlanInput = {
  goal: 'HM', today: '2027-01-04', raceDate: '2027-05-09', goalTimeS: 6300, runsPerWeek: 4, longRunDay: 6, currentKmPerWeek: 40, longestRunKm: 15, vdot: 50,
};
const active = { id: 1, input, plan: generatePlan(input), sessionIds: {} };
const run = runLog({ date: '2027-01-04' });
const NO_DISTANCE = 'Buổi chạy không có quãng đường, ví dụ trên máy chạy bộ, sẽ không được đồng bộ.';

const OFF = { available: true, connection: 'none', syncing: false, error: null, syncedAt: null, empty: false, ...actions };
const ON = { ...OFF, connection: 'on', syncedAt: new Date(2027, 0, 4, 6, 52).toISOString() };
const button = (name: string) => screen.getByRole('button', { name });
const queryButton = (name: string) => screen.queryByRole('button', { name });

beforeEach(() => {
  jest.clearAllMocks();
  mockPlanData = { status: 'ready', data: planData({ active, runs: [run] }), reload: jest.fn() };
  mockHealth = ON;
  jest.useFakeTimers({ now: new Date(2027, 0, 4, 9) });
});
afterEach(() => {
  jest.useRealTimers();
});

describe('not connected', () => {
  beforeEach(() => {
    mockHealth = OFF;
  });

  it('says what is read and where it is stored, and asks iOS only after "Kết nối"', async () => {
    await render(<AppleHealthScreen />);
    expect(screen.getByRole('header', { name: 'Apple Health' })).toBeOnTheScreen();
    expect(screen.getByText(CONSENT)).toBeOnTheScreen();
    expect(screen.getByText('Dùng Garmin hoặc COROS? Hãy bật ghi vào Apple Health trong ứng dụng của đồng hồ.')).toBeOnTheScreen();
    expect(screen.getByText('Nếu iOS hỏi khoảng thời gian, hãy chọn toàn bộ dữ liệu. PacePlan vẫn chỉ đọc các buổi chạy từ ngày đầu giáo án.')).toBeOnTheScreen();
    expect(screen.getByText(NO_DISTANCE)).toBeOnTheScreen();
    expect(actions.connect).not.toHaveBeenCalled();
    await fireEvent.press(button('Kết nối'));
    expect(actions.connect).toHaveBeenCalledTimes(1);
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('"Để sau" is remembered and closes the screen', async () => {
    await render(<AppleHealthScreen />);
    await fireEvent.press(button('Để sau'));
    expect(actions.later).toHaveBeenCalledTimes(1);
    expect(actions.connect).not.toHaveBeenCalled();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('opened from a link, with nothing to go back to, closing goes to the profile tab', async () => {
    mockRouter.canGoBack.mockReturnValueOnce(false);
    await render(<AppleHealthScreen />);
    await fireEvent.press(button('Để sau'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/profile');
  });

  it('after "Để sau" the runner can still connect here', async () => {
    mockHealth = { ...OFF, connection: 'later' };
    await render(<AppleHealthScreen />);
    await fireEvent.press(button('Kết nối'));
    expect(actions.connect).toHaveBeenCalledTimes(1);
  });

  it('a failed request for access says so, with "Kết nối" to try again', async () => {
    mockHealth = { ...OFF, error: 'failed' };
    await render(<AppleHealthScreen />);
    expect(screen.getByText('Không kết nối được Apple Health. Thử lại nhé.')).toBeOnTheScreen();
    expect(button('Kết nối')).toBeEnabled();
  });
});

describe('connected', () => {
  it('shows the last sync in local time, and syncs on request', async () => {
    await render(<AppleHealthScreen />);
    expect(screen.getByText('Đã kết nối')).toBeOnTheScreen();
    expect(screen.getByText(LAST_SYNC)).toBeOnTheScreen();
    expect(screen.getByText(NO_DISTANCE)).toBeOnTheScreen();
    for (const text of [CONSENT, NO_RUNS, EMPTY, FINISHED, NO_PLAN]) expect(screen.queryByText(text)).toBeNull();
    expect(queryButton('Kết nối')).toBeNull();
    await fireEvent.press(button('Đồng bộ ngay'));
    expect(actions.syncNow).toHaveBeenCalledTimes(1);
    await fireEvent.press(button('Đóng'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['its time', [run], ON, LAST_SYNC],
    ['its time and where to turn access on', [], { ...ON, empty: true }, `${LAST_SYNC}. ${NO_RUNS}`],
  ])('the end of a sync is announced once, with %s; an open screen says nothing by itself', async (_n, runs, after, said) => {
    mockPlanData.data = planData({ active, runs });
    const view = await render(<AppleHealthScreen />);
    expect(announce).not.toHaveBeenCalled();
    mockHealth = { ...ON, syncing: true };
    await view.rerender(<AppleHealthScreen />);
    expect(announce).not.toHaveBeenCalled();
    mockHealth = after;
    await view.rerender(<AppleHealthScreen />);
    await view.rerender(<AppleHealthScreen />);
    expect(announce.mock.calls).toEqual([[said]]);
  });

  it('stopping after a sync announces nothing more, also when the plan has ended', async () => {
    jest.setSystemTime(new Date(2027, 4, 10));
    mockHealth = { ...ON, syncing: true };
    const view = await render(<AppleHealthScreen />);
    mockHealth = ON;
    await view.rerender(<AppleHealthScreen />);
    mockHealth = OFF;
    await view.rerender(<AppleHealthScreen />);
    expect(announce.mock.calls).toEqual([[`${LAST_SYNC}. ${FINISHED}`]]);
  });

  it('a sync that fails announces only its error', async () => {
    mockHealth = { ...ON, syncing: true };
    const view = await render(<AppleHealthScreen />);
    mockHealth = { ...ON, error: 'failed' };
    await view.rerender(<AppleHealthScreen />);
    expect(announce.mock.calls).toEqual([['Không đồng bộ được. Thử lại nhé.']]);
  });

  it('stopping asks first and says that the stored runs stay', async () => {
    await render(<AppleHealthScreen />);
    await fireEvent.press(button('Ngừng đồng bộ'));
    expect(actions.stop).not.toHaveBeenCalled();
    const [title, message, buttons = []] = alert.mock.calls[0];
    expect([title, message]).toEqual(['Ngừng đồng bộ?', 'Các buổi chạy đã lưu vẫn còn trong PacePlan.']);
    expect(buttons.map((b) => [b.text, b.style])).toEqual([['Hủy', 'cancel'], ['Ngừng đồng bộ', 'destructive']]);
    await act(async () => buttons[0].onPress?.());
    expect(actions.stop).not.toHaveBeenCalled();
    await act(async () => buttons[1].onPress?.());
    expect(actions.stop).toHaveBeenCalledTimes(1);
  });

  it('synced but no run in this plan: says from which day runs count and where to turn access on (A12)', async () => {
    mockPlanData.data = planData({ active });
    mockHealth = { ...ON, empty: true };
    await render(<AppleHealthScreen />);
    expect(screen.getByText(NO_RUNS)).toBeOnTheScreen();
  });

  it('the runs of an earlier plan in the first week are no runs of this plan', async () => {
    mockPlanData.data = planData({ active, runs: [runLog({ date: '2027-01-03' })] });
    await render(<AppleHealthScreen />);
    expect(screen.getByText(NO_RUNS)).toBeOnTheScreen();
  });

  it('runs are stored, but a sync that read everything found none: says where access is (A80)', async () => {
    mockHealth = { ...ON, empty: true };
    await render(<AppleHealthScreen />);
    expect(screen.getByText(EMPTY)).toBeOnTheScreen();
    expect(screen.queryByText(NO_RUNS)).toBeNull();
  });

  it('from the day after the race on it says that the plan has ended, not that access is missing (B25)', async () => {
    mockPlanData.data = planData({ active });
    mockHealth = { ...ON, empty: true };
    jest.setSystemTime(new Date(2027, 4, 9, 23));
    const view = await render(<AppleHealthScreen />);
    expect(screen.queryByText(FINISHED)).toBeNull();
    await view.unmount();
    jest.setSystemTime(new Date(2027, 4, 10, 0, 1));
    await render(<AppleHealthScreen />);
    expect(screen.getByText(FINISHED)).toBeOnTheScreen();
    for (const text of [NO_RUNS, EMPTY]) expect(screen.queryByText(text)).toBeNull();
  });

  it.each([
    ['while syncing', { syncing: true }],
    ['after an error', { error: 'network' }],
    ['before the first sync', { syncedAt: null }],
  ])('%s it does not claim that there are no runs', async (_n, patch) => {
    for (const runs of [[], [run]]) {
      mockPlanData.data = planData({ active, runs });
      mockHealth = { ...ON, empty: true, ...patch };
      const view = await render(<AppleHealthScreen />);
      for (const text of [NO_RUNS, EMPTY]) expect(screen.queryByText(text)).toBeNull();
      await view.unmount();
    }
  });

  it('while syncing the button is busy; before the first sync there is no time to show', async () => {
    mockHealth = { ...ON, syncing: true, syncedAt: null };
    await render(<AppleHealthScreen />);
    expect(button('Đồng bộ ngay')).toBeBusy();
    expect(button('Đồng bộ ngay')).toBeDisabled();
    expect(screen.queryByText(/Đồng bộ lần cuối/)).toBeNull();
  });

  it.each([
    ['network', 'Không có kết nối mạng. Kiểm tra mạng rồi thử lại.'],
    ['failed', 'Không đồng bộ được. Thử lại nhé.'],
  ])('a %s error shows its text, and "Đồng bộ ngay" tries again', async (error, text) => {
    mockHealth = { ...ON, error };
    await render(<AppleHealthScreen />);
    expect(screen.getByText(text)).toBeOnTheScreen();
    await fireEvent.press(button('Đồng bộ ngay'));
    expect(actions.syncNow).toHaveBeenCalledTimes(1);
  });

  it('without a plan it says when syncing starts, and offers no sync', async () => {
    mockPlanData.data = planData();
    mockHealth = { ...ON, syncedAt: null };
    await render(<AppleHealthScreen />);
    expect(screen.getByText(NO_PLAN)).toBeOnTheScreen();
    expect(screen.queryByText(NO_RUNS)).toBeNull();
    expect(queryButton('Đồng bộ ngay')).toBeNull();
    expect(button('Ngừng đồng bộ')).toBeOnTheScreen();
  });

  it('while the plan loads, or when that failed, it does not claim there is no plan, and stopping still works', async () => {
    mockPlanData = { ...mockPlanData, status: 'loading', data: null };
    const view = await render(<AppleHealthScreen />);
    expect(screen.getByText('Đang tải…')).toBeOnTheScreen();
    expect(screen.queryByText(NO_PLAN)).toBeNull();
    expect(announce).not.toHaveBeenCalled();
    mockPlanData = { ...mockPlanData, status: 'error' };
    await view.rerender(<AppleHealthScreen />);
    expect(announce.mock.calls).toEqual([['Không tải được dữ liệu. Kiểm tra mạng rồi thử lại.']]);
    expect(screen.queryByText(NO_PLAN)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /Thử lại/ }));
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1);
    expect(button('Ngừng đồng bộ')).toBeOnTheScreen();
  });
});
