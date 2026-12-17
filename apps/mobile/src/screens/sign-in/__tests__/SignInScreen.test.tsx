import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { signInWithGoogle } from '@/auth/auth';

import { setPendingResult } from '@/data/pendingResult';

import SignInScreen from '../SignInScreen';

jest.mock('@/auth/auth', () => ({ signInWithGoogle: jest.fn() }));
const mockRouter = { back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

const google = jest.mocked(signInWithGoogle);
const pressGoogle = () => fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục với Google' }));

beforeEach(() => {
  jest.clearAllMocks();
  setPendingResult(null);
});

// Renders the real hook (no mock): asserts only what the runner sees.
describe('SignInScreen', () => {
  it('shows the title, the Google button and the method line', async () => {
    await render(<SignInScreen />);
    expect(screen.getByRole('header', { name: 'Đăng nhập' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Tiếp tục với Google' })).toBeOnTheScreen();
    expect(screen.getByText('Dựa trên phương pháp Jack Daniels')).toBeOnTheScreen();
  });

  it('once signed in with a pending result, opens create-plan on top of Today', async () => {
    google.mockResolvedValue({ ok: true });
    setPendingResult({ distanceM: 5000, durationS: 1157, date: '2026-12-01' });
    await render(<SignInScreen />);
    await pressGoogle();
    expect(mockRouter.replace).toHaveBeenCalledWith('/today');
    expect(mockRouter.navigate).toHaveBeenCalledWith('/create-plan');
  });

  it('once signed in without a pending result, opens Today', async () => {
    google.mockResolvedValue({ ok: true });
    await render(<SignInScreen />);
    await pressGoogle();
    expect(mockRouter.replace).toHaveBeenCalledWith('/today');
    expect(mockRouter.navigate).not.toHaveBeenCalled();
  });

  it('shows no error when the user cancels (Review Focus 5)', async () => {
    google.mockResolvedValue({ ok: false, error: 'cancelled' });
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await render(<SignInScreen />);
    await pressGoogle();
    expect(screen.queryByText(/Không/)).toBeNull();
    expect(announce).not.toHaveBeenCalled();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('shows and announces an error when sign-in fails', async () => {
    google.mockResolvedValue({ ok: false, error: 'failed' });
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await render(<SignInScreen />);
    await pressGoogle();
    expect(screen.getByText('Không đăng nhập được. Thử lại nhé.')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('Không đăng nhập được. Thử lại nhé.');
  });

  it('lets the runner try again after sign-in fails', async () => {
    google.mockResolvedValueOnce({ ok: false, error: 'failed' }).mockResolvedValueOnce({ ok: true });
    await render(<SignInScreen />);
    await pressGoogle();
    expect(screen.getByRole('button', { name: 'Tiếp tục với Google' })).toBeEnabled();
    await pressGoogle();
    expect(mockRouter.replace).toHaveBeenCalledWith('/today');
  });

  it('says so when there is no network', async () => {
    google.mockResolvedValue({ ok: false, error: 'network' });
    await render(<SignInScreen />);
    await pressGoogle();
    expect(screen.getByText('Không có kết nối mạng. Kiểm tra mạng rồi thử lại.')).toBeOnTheScreen();
  });

  it('"Để sau" goes back, or home when opened without history', async () => {
    await render(<SignInScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Để sau' }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    mockRouter.canGoBack.mockReturnValueOnce(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Để sau' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });

  it('both legal names are links to their page', async () => {
    await render(<SignInScreen />);
    expect(screen.getByText('Khi tiếp tục, bạn đồng ý với Điều khoản sử dụng và Chính sách quyền riêng tư.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Điều khoản sử dụng' }));
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/page/terms');
    await fireEvent.press(screen.getByRole('link', { name: 'Chính sách quyền riêng tư' }));
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/page/privacy');
  });
});
