import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { appleSignInAvailable, signInWithApple, signInWithGoogle } from '@/auth/auth';

import { setPendingResult } from '@/data/pendingResult';

import SignInScreen from '../SignInScreen';

jest.mock('@/auth/auth', () => ({ signInWithGoogle: jest.fn(), signInWithApple: jest.fn(), appleSignInAvailable: jest.fn() }));
// The native button only exists on a device; this one has the system button's role and label.
jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationButtonType: { CONTINUE: 1 },
  AppleAuthenticationButtonStyle: { WHITE: 0 },
  AppleAuthenticationButton: ({ onPress }: { onPress: () => void }) =>
    jest.requireActual('react').createElement(jest.requireActual('react-native').Pressable, { accessibilityRole: 'button', accessibilityLabel: 'Continue with Apple', onPress }),
}));
const mockRouter = { back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: jest.fn(() => true) };
let mockParams: { next?: string } = {};
const mockScreen = jest.fn<null, [{ options: object }]>(() => null);
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: (props: { options: object }) => mockScreen(props) },
}));

const google = jest.mocked(signInWithGoogle);
const apple = jest.mocked(signInWithApple);
const pressApple = () => fireEvent.press(screen.getByRole('button', { name: 'Continue with Apple' }));
const pressGoogle = () => fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục với Google' }));

beforeEach(() => {
  jest.clearAllMocks();
  setPendingResult(null);
  mockParams = {};
  jest.mocked(appleSignInAvailable).mockResolvedValue(true);
});

// Renders the real hook (no mock): asserts only what the runner sees.
describe('SignInScreen', () => {
  it('shows the title, the Google button and the method line', async () => {
    await render(<SignInScreen />);
    expect(screen.getByRole('header', { name: 'Đăng nhập' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Tiếp tục với Google' })).toBeOnTheScreen();
    expect(screen.getByText('Dựa trên phương pháp Jack Daniels')).toBeOnTheScreen();
  });

  it('opened by "Tạo giáo án", it goes on to create-plan on top of Today', async () => {
    google.mockResolvedValue({ ok: true });
    mockParams = { next: 'create-plan' };
    await render(<SignInScreen />);
    await pressGoogle();
    expect(mockRouter.replace).toHaveBeenCalledWith('/today');
    expect(mockRouter.navigate).toHaveBeenCalledWith('/create-plan');
  });

  it.each([[{}], [{ next: '/delete-account' }]])('opened with %j it goes to Today, also with a result on the calculator', async (params) => {
    google.mockResolvedValue({ ok: true });
    mockParams = params;
    setPendingResult({ distanceM: 5000, durationS: 1157, date: '2026-12-01' });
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
    expect(announce.mock.calls).toEqual([['Đang đăng nhập…']]); // and nothing after it
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('shows and announces an error when sign-in fails', async () => {
    google.mockResolvedValue({ ok: false, error: 'failed' });
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await render(<SignInScreen />);
    await pressGoogle();
    expect(screen.getByText('Không đăng nhập được. Thử lại nhé.')).toBeOnTheScreen();
    expect(announce.mock.calls).toEqual([['Đang đăng nhập…'], ['Không đăng nhập được. Thử lại nhé.']]);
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

  describe('with Apple', () => {
    it('shows the Apple button above Google', async () => {
      await render(<SignInScreen />);
      expect(await screen.findByRole('button', { name: 'Continue with Apple' })).toBeOnTheScreen();
      const buttons = screen.getAllByRole('button');
      const at = (name: string) => buttons.indexOf(screen.getByRole('button', { name }));
      expect(at('Continue with Apple')).toBeLessThan(at('Tiếp tục với Google'));
    });

    it('has no Apple button where the system cannot sign in with Apple, and Google still works', async () => {
      jest.mocked(appleSignInAvailable).mockResolvedValue(false);
      google.mockResolvedValue({ ok: true });
      await render(<SignInScreen />);
      expect(screen.queryByRole('button', { name: 'Continue with Apple' })).toBeNull();
      await pressGoogle();
      expect(mockRouter.replace).toHaveBeenCalledWith('/today');
    });

    it('opened by "Tạo giáo án", it goes on to create-plan on top of Today, as Google does', async () => {
      apple.mockResolvedValue({ ok: true });
      mockParams = { next: 'create-plan' };
      await render(<SignInScreen />);
      await screen.findByRole('button', { name: 'Continue with Apple' });
      await pressApple();
      expect(mockRouter.replace).toHaveBeenCalledWith('/today');
      expect(mockRouter.navigate).toHaveBeenCalledWith('/create-plan');
    });

    it('shows no error when the user cancels the Apple sheet', async () => {
      apple.mockResolvedValue({ ok: false, error: 'cancelled' });
      await render(<SignInScreen />);
      await screen.findByRole('button', { name: 'Continue with Apple' });
      await pressApple();
      expect(screen.queryByText(/Không/)).toBeNull();
    });

    it('shows the same error text when Apple sign-in fails', async () => {
      apple.mockResolvedValue({ ok: false, error: 'failed' });
      await render(<SignInScreen />);
      await screen.findByRole('button', { name: 'Continue with Apple' });
      await pressApple();
      expect(screen.getByText('Không đăng nhập được. Thử lại nhé.')).toBeOnTheScreen();
    });

    it('while one sign-in runs, Google is disabled and a second tap on Apple starts nothing', async () => {
      let finish: (r: { ok: true }) => void = () => {};
      apple.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      await render(<SignInScreen />);
      await screen.findByRole('button', { name: 'Continue with Apple' });
      await pressApple();
      await pressApple();
      await pressGoogle();
      expect(screen.getByRole('button', { name: 'Tiếp tục với Google' })).toBeDisabled();
      expect(screen.getByText('Đang đăng nhập…')).toBeOnTheScreen();
      expect(apple).toHaveBeenCalledTimes(1);
      expect(google).not.toHaveBeenCalled();
      await act(async () => finish({ ok: true }));
      expect(mockRouter.replace).toHaveBeenCalledWith('/today');
    });
  });

  it('"Để sau" goes back, or home when opened without history', async () => {
    await render(<SignInScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Để sau' }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    mockRouter.canGoBack.mockReturnValueOnce(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Để sau' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });

  it('"Để sau" and the swipe back are off while signing in, so the answer finds its screen (A69)', async () => {
    let finish: (r: { ok: false; error: 'cancelled' }) => void = () => {};
    google.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    await render(<SignInScreen />);
    expect(mockScreen.mock.lastCall?.[0].options).toEqual({ gestureEnabled: true });
    await pressGoogle();
    expect(screen.getByRole('button', { name: 'Để sau' })).toBeDisabled();
    expect(mockScreen.mock.lastCall?.[0].options).toEqual({ gestureEnabled: false });
    await act(async () => finish({ ok: false, error: 'cancelled' }));
    expect(screen.getByRole('button', { name: 'Để sau' })).toBeEnabled();
  });

  it('both legal names are links to their page', async () => {
    await render(<SignInScreen />);
    expect(screen.getByText('Khi tiếp tục, bạn đồng ý với:')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Điều khoản sử dụng' }));
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/page/terms');
    await fireEvent.press(screen.getByRole('link', { name: 'Chính sách quyền riêng tư' }));
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/page/privacy');
  });
});
