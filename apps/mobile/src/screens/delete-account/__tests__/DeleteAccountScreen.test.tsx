import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { deleteAccount, type DeleteAccountResult } from '@/auth/auth';
import { getConnection, setConnection } from '@/data/healthConnection';

import DeleteAccountScreen from '../DeleteAccountScreen';

const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
const mockScreen = jest.fn<null, [{ options: object }]>(() => null);
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, Stack: { Screen: (props: { options: object }) => mockScreen(props) } }));
jest.mock('@/auth/auth', () => ({ deleteAccount: jest.fn() }));
jest.mock('@/auth/SessionProvider', () => ({ useSession: () => ({ session: { user: { id: 'u1' } } }) }));
const remove = jest.mocked(deleteAccount);

const deleteButton = () => screen.getByRole('button', { name: 'Xóa vĩnh viễn' });
const keepButton = () => screen.getByRole('button', { name: 'Giữ tài khoản' });

beforeEach(() => {
  jest.clearAllMocks();
  remove.mockResolvedValue({ ok: true });
});

describe('DeleteAccountScreen', () => {
  it('says what is lost and deletes nothing until "Xóa vĩnh viễn"', async () => {
    await render(<DeleteAccountScreen />);
    expect(screen.getByRole('header', { name: 'Xóa tài khoản' })).toBeOnTheScreen();
    expect(screen.getByText('Tài khoản, giáo án, kết quả, buổi chạy đã đồng bộ và hồ sơ của bạn sẽ bị xóa vĩnh viễn. Không thể khôi phục.')).toBeOnTheScreen();
    expect(remove).not.toHaveBeenCalled();
  });

  it('"Xóa vĩnh viễn" tapped twice deletes once, with both buttons and the back gesture off meanwhile', async () => {
    let finish: (r: DeleteAccountResult) => void = () => {};
    remove.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await render(<DeleteAccountScreen />);
    const target = deleteButton();
    await act(async () => {
      void fireEvent.press(target);
      void fireEvent.press(target);
    });
    expect(remove).toHaveBeenCalledTimes(1);
    expect(deleteButton()).toBeDisabled();
    expect(deleteButton()).toBeBusy();
    expect(keepButton()).toBeDisabled();
    expect(mockScreen).toHaveBeenLastCalledWith({ options: { gestureEnabled: false } });
    await act(async () => finish({ ok: true }));
  });

  it('the Apple Health connection leaves the phone with the account, and only then', async () => {
    const connection = { planId: 1, anchor: 'a1', syncedAt: null };
    setConnection('u1', connection);
    remove.mockResolvedValueOnce({ ok: false, error: 'failed' });
    await render(<DeleteAccountScreen />);
    await fireEvent.press(deleteButton());
    expect(getConnection('u1')).toEqual(connection);
    await fireEvent.press(deleteButton());
    expect(getConnection('u1')).toBeNull();
  });

  it('"Giữ tài khoản" goes back without deleting', async () => {
    await render(<DeleteAccountScreen />);
    await fireEvent.press(keepButton());
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
  });

  it('opened from a link, with nothing to go back to, "Giữ tài khoản" goes to the profile tab', async () => {
    mockRouter.canGoBack.mockReturnValueOnce(false);
    await render(<DeleteAccountScreen />);
    await fireEvent.press(keepButton());
    expect(mockRouter.replace).toHaveBeenCalledWith('/profile');
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it.each([
    ['failed', 'Không xóa được tài khoản. Thử lại nhé.'],
    ['network', 'Không có kết nối mạng. Kiểm tra mạng rồi thử lại.'],
  ] as const)('a %s error shows its text, and the next tap tries again', async (error, text) => {
    remove.mockResolvedValueOnce({ ok: false, error });
    await render(<DeleteAccountScreen />);
    await fireEvent.press(deleteButton());
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(deleteButton()).toBeEnabled();
    expect(mockScreen).toHaveBeenLastCalledWith({ options: { gestureEnabled: true } });
    await fireEvent.press(deleteButton());
    expect(remove).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(text)).toBeNull();
  });

  it('closing the Apple sheet shows no error, and the button works again', async () => {
    remove.mockResolvedValueOnce({ ok: false, error: 'cancelled' });
    await render(<DeleteAccountScreen />);
    await fireEvent.press(deleteButton());
    expect(deleteButton()).toBeEnabled();
    expect(screen.queryByText('Không xóa được tài khoản. Thử lại nhé.')).toBeNull();
    await fireEvent.press(deleteButton());
    expect(remove).toHaveBeenCalledTimes(2);
  });
});
