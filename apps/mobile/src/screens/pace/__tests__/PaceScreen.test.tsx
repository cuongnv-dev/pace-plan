import { formatPace, pacesForVdot, vdotFromResult } from '@paceplan/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { getPendingResult, setPendingResult } from '@/data/pendingResult';
import { toIsoDate } from '@/i18n/isoDate';

import PaceScreen from '../PaceScreen';

const mockRouter = { navigate: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
let mockSession: object | null = null;
jest.mock('@/auth/SessionProvider', () => ({ useSession: () => ({ session: mockSession }) }));
beforeEach(() => {
  jest.useFakeTimers();
  mockSession = null;
  mockRouter.navigate.mockClear();
  setPendingResult(null);
});

// Renders the real hook (no mock): asserts only what the runner sees.
const DURATION = 'Thời gian';

async function calculate({ distance, km, time }: { distance: string; km?: string; time: string }) {
  await render(<PaceScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: distance }));
  if (km !== undefined) await fireEvent.changeText(screen.getByLabelText('Quãng đường (km)'), km);
  await fireEvent.changeText(screen.getByLabelText(DURATION), time);
}
const pause = () => act(() => jest.advanceTimersByTime(1000)); // the typing pause that brings errors out
const pressCalculate = () => fireEvent.press(screen.getByRole('button', { name: 'Tính' }));

afterEach(() => jest.useRealTimers());

describe('PaceScreen', () => {
  it('"Tính" is disabled until the form is valid', async () => {
    await render(<PaceScreen />);
    const button = () => screen.getByRole('button', { name: 'Tính' });
    expect(button()).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText(DURATION), '1917');
    expect(button()).toBeEnabled();
    await fireEvent.press(screen.getByRole('radio', { name: 'Khác' })); // the km are missing
    expect(button()).toBeDisabled();
  });

  it('shows the title as a header and the result range', async () => {
    await render(<PaceScreen />);
    expect(screen.getByRole('header', { name: 'Pace' })).toBeOnTheScreen();
    expect(screen.getByText('Nhập kết quả một giải hoặc một lần chạy hết sức, từ 1,5 km đến 42,195 km, để tính pace tập.')).toBeOnTheScreen();
    expect(screen.queryByText('E')).toBeNull();
  });

  it('signed out, a returning runner has a way to sign in without a result; signed in it is gone (A36)', async () => {
    const view = await render(<PaceScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Đã có tài khoản? Đăng nhập' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/sign-in');
    await view.unmount();
    mockSession = { user: { id: 'u1' } };
    await render(<PaceScreen />);
    expect(screen.queryByRole('button', { name: /Đăng nhập/ })).toBeNull();
  });

  it('5K in 19:17 shows VDOT 52,0 (vdoto2 fixture) and the five zone rows', async () => {
    await calculate({ distance: '5K', time: '19:17' });
    await pressCalculate();
    expect(screen.getByText('52,0')).toBeOnTheScreen();
    for (const z of ['E', 'M', 'T', 'I', 'R']) expect(screen.getByText(z)).toBeOnTheScreen();
    expect(screen.getByText(formatPace(pacesForVdot(vdotFromResult(5000, 1157)).T))).toBeOnTheScreen();
    expect(screen.getByText(/pace là ước tính/)).toBeOnTheScreen();
    expect(screen.getByText(/Jack Daniels/)).toBeOnTheScreen();
  });

  it('1:45 for an HM is an error near the time field, with no table (Review Focus 1)', async () => {
    await calculate({ distance: 'Half marathon', time: '1:45' });
    expect(screen.getByRole('button', { name: 'Tính' })).toBeDisabled();
    await pause();
    expect(screen.getByLabelText(/^Thời gian, Thời gian phải từ 3 phút 30 giây đến 6 giờ\..*1 giờ 45 phút$/)).toBeOnTheScreen();
    expect(screen.queryByText('T')).toBeNull();
  });

  it('a custom 21,0975 km in 1:45:00 shows the table (Review Focus 3)', async () => {
    await calculate({ distance: 'Khác', km: '21,0975', time: '1:45:00' });
    await pressCalculate();
    expect(screen.getByText('T')).toBeOnTheScreen();
  });

  it('5K in 26:00 (VDOT ~36.6, above the minimum of 30) shows the table', async () => {
    await calculate({ distance: '5K', time: '26:00' });
    await pressCalculate();
    expect(screen.getByText('T')).toBeOnTheScreen();
  });

  it('5K in 32:00 (VDOT ~28.5, below 30) shows only a message: no table, no 5K guide', async () => {
    expect(vdotFromResult(5000, 32 * 60)).toBeLessThan(30);
    await calculate({ distance: '5K', time: '32:00' });
    expect(screen.getByRole('button', { name: 'Tính' })).toBeDisabled();
    await pause();
    expect(screen.getByText(/^PacePlan chưa hỗ trợ thành tích này\./)).toBeOnTheScreen();
    expect(screen.queryByText('T')).toBeNull();
    expect(screen.queryByText(/chạy thử 5K/)).toBeNull();
  });

  it('a result 50 days old shows the aging warning and still the table', async () => {
    await calculate({ distance: '5K', time: '19:17' });
    const date = new Date();
    date.setDate(date.getDate() - 50);
    await fireEvent(screen.getByTestId('result-date'), 'dateChange', { nativeEvent: { date: date.toISOString() } }); // native event shape
    await pressCalculate();
    expect(screen.getByText(/hơn 6 tuần/)).toBeOnTheScreen();
    expect(screen.getByText('T')).toBeOnTheScreen();
  });

  it('a time that is not valid clears the previous table', async () => {
    await calculate({ distance: '5K', time: '19:17' });
    await pressCalculate();
    await fireEvent.changeText(screen.getByLabelText(DURATION), 'abc');
    expect(screen.queryByText('T')).toBeNull();
  });

  it('hides the result as soon as the form changes, so it never sits next to other inputs', async () => {
    await calculate({ distance: '5K', time: '19:17' });
    await pressCalculate();
    await fireEvent.press(screen.getByRole('radio', { name: 'Half marathon' }));
    expect(screen.queryByText('52,0')).toBeNull();
  });

  it('formats the time while typing digits only: 14500 for an HM is 1:45:00', async () => {
    await calculate({ distance: 'Half marathon', time: '14500' });
    expect(screen.getByDisplayValue('1:45:00')).toBeOnTheScreen();
    await pressCalculate();
    expect(screen.getByText('T')).toBeOnTheScreen();
  });

  it('offers "Tạo giáo án" only with a result, and asks a signed-out runner to sign in', async () => {
    await calculate({ distance: '5K', time: '19:17' });
    expect(screen.queryByRole('button', { name: 'Tạo giáo án' })).toBeNull();
    await pressCalculate();
    await fireEvent.press(screen.getByRole('button', { name: 'Tạo giáo án' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/sign-in?next=create-plan');
  });

  it('signed in, "Tạo giáo án" carries the result into create-plan (spec 5 step 2)', async () => {
    mockSession = { user: { id: 'u1' } };
    await calculate({ distance: '5K', time: '19:17' });
    await pressCalculate();
    await fireEvent.press(screen.getByRole('button', { name: 'Tạo giáo án' }));
    expect(getPendingResult()).toMatchObject({ distanceM: 5000, durationS: 1157 });
    expect(mockRouter.navigate).toHaveBeenCalledWith('/create-plan');
  });

  it('a calculated result is the one a plan starts from, wherever the plan is begun; an edit takes it back (A1, B5)', async () => {
    await calculate({ distance: '10K', time: '40:00' });
    expect(getPendingResult()).toBeNull();
    await pressCalculate();
    expect(getPendingResult()).toMatchObject({ distanceM: 10000, durationS: 2400 });
    await fireEvent.changeText(screen.getByLabelText(DURATION), '50:00');
    expect(getPendingResult()).toBeNull();
    await pressCalculate();
    expect(getPendingResult()).toMatchObject({ distanceM: 10000, durationS: 3000 });
  });

  it('signed in, it opens with the result carried through sign-in, so the plan starts from what it shows', async () => {
    mockSession = { user: { id: 'u1' } };
    setPendingResult({ distanceM: 10000, durationS: 3000, date: toIsoDate(new Date()) });
    await render(<PaceScreen />);
    expect(screen.getByRole('radio', { name: '10K' })).toBeChecked();
    expect(screen.getByDisplayValue('50:00')).toBeOnTheScreen();
    expect(screen.getByText('40,0')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText(DURATION), '');
    expect(screen.queryByText('40,0')).toBeNull();
    expect(getPendingResult()).toBeNull();
  });

  it('signed out, it opens empty: a result still there is of the account that just left', async () => {
    setPendingResult({ distanceM: 10000, durationS: 3000, date: toIsoDate(new Date()) });
    await render(<PaceScreen />);
    expect(screen.queryByDisplayValue('50:00')).toBeNull();
    expect(screen.queryByText('40,0')).toBeNull();
  });

  it('"Giới thiệu" opens the about page', async () => {
    await render(<PaceScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Giới thiệu' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/page/about');
  });
});
