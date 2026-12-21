import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { clearPlanDraft, getPlanDraft } from '@/data/planDraft';
import { setPendingResult } from '@/data/pendingResult';
import { toIsoDate } from '@/i18n/isoDate';

import CreatePlanScreen from '../CreatePlanScreen';

const mockRouter = { replace: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
let mockFocus: () => void = () => {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => mockRouter,
    useCanGoBack: () => mockRouter.canGoBack(),
    useFocusEffect: (onFocus: () => void) => {
      useEffect(() => {
        mockFocus = onFocus;
        onFocus();
      }, [onFocus]);
    },
  };
});
let mockPlanData: { status: string; data: object | null; reload: jest.Mock } = { status: 'ready', data: null, reload: jest.fn() };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));

const READY = { status: 'ready', data: { vdot: 50, vdotHistory: [], active: null, profile: null }, reload: jest.fn() };
const PENDING = { distanceM: 5000, durationS: 1157, date: '2026-12-01' };
const daysFromNow = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d;
};
const pickDate = (days: number) =>
  fireEvent(screen.getByTestId('race-date'), 'dateChange', { nativeEvent: { date: daysFromNow(days).toISOString() } });
const typeTime = (text: string) => fireEvent.changeText(screen.getByLabelText('Thời gian mục tiêu'), text);
const nextButton = () => screen.getByRole('button', { name: 'Tiếp tục' });
const next = () => fireEvent.press(nextButton());
const pause = () => act(() => jest.advanceTimersByTime(1000)); // the typing pause that brings errors out

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockPlanData = { ...READY };
  mockRouter.canGoBack.mockReturnValue(true);
  setPendingResult(null);
  clearPlanDraft();
});

afterEach(() => jest.useRealTimers());

describe('CreatePlanScreen', () => {
  it('shows the goal form with HM chosen and no VDOT notice', async () => {
    await render(<CreatePlanScreen />);
    expect(screen.getByRole('header', { name: 'Tạo giáo án' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Half marathon' })).toBeChecked();
    expect(screen.queryByText('Về Pace')).toBeNull();
  });

  it('the calendar offers no race day after 26 weeks', async () => {
    await render(<CreatePlanScreen />);
    expect(new Date(screen.getByTestId('race-date').props.range.end).toDateString()).toBe(daysFromNow(182).toDateString());
  });

  it.each([
    [83, 'Ngày đua phải cách hôm nay ít nhất 12 tuần'],
    [183, 'Ngày đua không được cách hôm nay quá 26 tuần'],
  ])('a race date %i days out shows the error at once and disables "Tiếp tục"', async (days, text) => {
    await render(<CreatePlanScreen />);
    await typeTime('14500');
    expect(nextButton()).toBeEnabled();
    await pickDate(days);
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(nextButton()).toBeDisabled();
  });

  it('430 for a marathon asks for the hours after a pause, "Tiếp tục" stays disabled (Review Focus 1)', async () => {
    await render(<CreatePlanScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Marathon' }));
    await typeTime('430');
    expect(screen.getByLabelText('Thời gian mục tiêu')).toBeOnTheScreen(); // no error while typing
    await pause();
    expect(screen.getByLabelText('Thời gian mục tiêu, Thời gian mục tiêu phải từ 2 giờ 1 phút 16 giây đến 6 giờ, ví dụ 43000 thành 4 giờ 30 phút')).toBeOnTheScreen();
    expect(nextButton()).toBeDisabled();
  });

  it.each([
    ['HM', '75', '75, Nhập đủ giờ, phút và giây (phút và giây dưới 60), ví dụ 14500 thành 1:45:00'],
    ['HM', '17500', '1:75:00, Nhập đủ giờ, phút và giây (phút và giây dưới 60), ví dụ 14500 thành 1:45:00'], // all digits, no such time
    ['FM', '4', '4, Nhập đủ giờ, phút và giây (phút và giây dưới 60), ví dụ 43000 thành 4:30:00'],
    ['HM', '4500', 'Thời gian mục tiêu phải từ 57:52 đến 6:00:00, ví dụ 14500 thành 1:45:00'],
    ['HM', '61500', 'Thời gian mục tiêu phải từ 57:52 đến 6:00:00, ví dụ 14500 thành 1:45:00'],
  ])('%s, %s typed: the error names the mistake, with an example of that race (A18)', async (goal, digits, error) => {
    await render(<CreatePlanScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: goal === 'HM' ? 'Half marathon' : 'Marathon' }));
    await typeTime(digits);
    await pause();
    expect(screen.getByText(error.replace(/^[\d:]+, /, ''))).toBeOnTheScreen();
  });

  it('a valid goal is kept in the draft and goes to the profile step', async () => {
    await render(<CreatePlanScreen />);
    await typeTime('14500');
    await next();
    expect(mockRouter.navigate).toHaveBeenCalledWith('/create-plan/profile');
    expect(getPlanDraft().goal).toMatchObject({ goal: 'HM', goalTime: '1:45:00' });
  });

  const TOO_SOON = 'Ngày đua phải cách hôm nay ít nhất 12 tuần';
  const nextDay = () => jest.setSystemTime(Date.now() + 86_400_000);

  it('left open until the race is too close, "Tiếp tục" says so instead of doing nothing (B20)', async () => {
    await render(<CreatePlanScreen />);
    await pickDate(84);
    await typeTime('14500');
    nextDay();
    await next();
    expect(mockRouter.navigate).not.toHaveBeenCalled();
    expect(screen.getByText(TOO_SOON)).toBeOnTheScreen();
    expect(nextButton()).toBeDisabled();
  });

  it('back on this step on a later day, it says at once that the race is too close (B21)', async () => {
    await render(<CreatePlanScreen />);
    await pickDate(84);
    await typeTime('14500');
    nextDay();
    await act(() => mockFocus());
    expect(screen.getByText(TOO_SOON)).toBeOnTheScreen();
  });

  it('in front again on a later day, the calendar and the check move to that day', async () => {
    const listen = jest.mocked(AppState.addEventListener); // a mock already, in React Native's own Jest setup
    const range = () => {
      const { start, end } = screen.getByTestId('race-date').props.range;
      return [start, end].map((d) => toIsoDate(new Date(d)));
    };
    await render(<CreatePlanScreen />);
    await pickDate(84);
    expect(range()).toEqual([toIsoDate(daysFromNow(0)), toIsoDate(daysFromNow(182))]);
    nextDay();
    await act(async () => listen.mock.calls.forEach(([, onChange]) => onChange('active')));
    expect(range()).toEqual([toIsoDate(daysFromNow(0)), toIsoDate(daysFromNow(182))]);
    expect(screen.getByText(TOO_SOON)).toBeOnTheScreen();
  });

  it('comes back with what was typed', async () => {
    const first = await render(<CreatePlanScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Marathon' }));
    await typeTime('34500');
    await next();
    await first.unmount();
    await render(<CreatePlanScreen />);
    expect(screen.getByRole('radio', { name: 'Marathon' })).toBeChecked();
    expect(screen.getByDisplayValue('3:45:00')).toBeOnTheScreen();
  });

  it('a pending result stands in for the VDOT: the form shows, no notice', async () => {
    mockPlanData = { status: 'ready', data: { ...READY.data, vdot: null }, reload: jest.fn() };
    setPendingResult(PENDING);
    await render(<CreatePlanScreen />);
    expect(screen.getByLabelText('Thời gian mục tiêu')).toBeOnTheScreen();
  });

  const REPLACES = 'Khi bạn lưu giáo án mới, nó sẽ thay giáo án hiện tại. Giáo án cũ hiện chưa xem lại được.';
  it('with an active plan it says that the new one replaces it, wherever the form was opened from (A34)', async () => {
    const view = await render(<CreatePlanScreen />);
    expect(screen.queryByText(REPLACES)).toBeNull();
    await view.unmount();
    mockPlanData = { ...READY, data: { ...READY.data, active: { id: 5 } } };
    await render(<CreatePlanScreen />);
    expect(screen.getByText(REPLACES)).toBeOnTheScreen();
  });

  it('a typed result that is not used is named with the VDOT that is, unless it is the saved one (A35)', async () => {
    const NOT_USED = 'Giáo án dùng VDOT 50,0 đã lưu, không dùng kết quả vừa nhập. Muốn đổi, hãy vào Pace > Nhập kết quả mới.';
    const saved = (result: object | null) => ({ ...READY, data: { ...READY.data, vdotHistory: [{ id: 1, vdot: 50, appliedOn: '2026-12-01', result }] } });
    const shows = async () => {
      const view = await render(<CreatePlanScreen />);
      const text = screen.queryByText(NOT_USED);
      await view.unmount();
      return text !== null;
    };
    mockPlanData = saved(null);
    expect(await shows()).toBe(false); // nothing was typed
    setPendingResult(PENDING);
    expect(await shows()).toBe(true);
    mockPlanData = saved({ ...PENDING, durationS: 1200, id: 1, badConditions: false });
    expect(await shows()).toBe(true);
    mockPlanData = saved({ ...PENDING, id: 1, badConditions: false });
    expect(await shows()).toBe(false);
  });

  const AGING = 'Kết quả đang dùng đã hơn 6 tuần nên pace có thể không còn đúng.';
  const STALE = 'Kết quả đang dùng đã hơn 12 tuần. Nên nhập một kết quả mới hơn.';
  it.each([
    [42, null],
    [43, AGING],
    [84, AGING],
    [85, STALE],
  ])('a saved result from %i days ago: %s (A110)', async (days, warning) => {
    const result = { ...PENDING, date: toIsoDate(daysFromNow(-days)), id: 1, badConditions: false };
    mockPlanData = { ...READY, data: { ...READY.data, vdotHistory: [{ id: 1, vdot: 50, appliedOn: result.date, result }] } };
    await render(<CreatePlanScreen />);
    expect([AGING, STALE].filter((text) => screen.queryByText(text))).toEqual(warning ? [warning] : []);
    await typeTime('14500');
    expect(nextButton()).toBeEnabled(); // it only warns
  });

  it('no VDOT and no pending result: a notice with "Về Pace" in place of the form', async () => {
    mockPlanData = { status: 'ready', data: { ...READY.data, vdot: null }, reload: jest.fn() };
    await render(<CreatePlanScreen />);
    expect(screen.getByText(/Cần một kết quả chạy/)).toBeOnTheScreen();
    expect(screen.queryByLabelText('Thời gian mục tiêu')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Về Pace' }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/pace');
  });

  it.each(['ready', 'error'])('opened from a link (%s), with no screen below, "Đóng" goes to Today (A82)', async (status) => {
    mockPlanData = { ...READY, status };
    const view = await render(<CreatePlanScreen />);
    expect(screen.queryByRole('button', { name: 'Đóng' })).toBeNull();
    await view.unmount();
    mockRouter.canGoBack.mockReturnValue(false);
    await render(<CreatePlanScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/today');
    mockRouter.canGoBack.mockReturnValue(true); // a screen came below it before the tap
    await fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
    expect([mockRouter.back.mock.calls.length, mockRouter.replace.mock.calls.length]).toEqual([1, 1]);
  });

  it('loading shows "Đang tải…", an error offers "Thử lại"', async () => {
    mockPlanData = { status: 'loading', data: null, reload: jest.fn() };
    const view = await render(<CreatePlanScreen />);
    expect(screen.getByText('Đang tải…')).toBeOnTheScreen();
    await view.unmount();
    mockPlanData = { status: 'error', data: null, reload: jest.fn() };
    await render(<CreatePlanScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(mockPlanData.reload).toHaveBeenCalled();
  });
});
