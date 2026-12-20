import { act, renderHook } from '@testing-library/react-native';
import * as Updates from 'expo-updates';
import { AppState, type AppStateStatus } from 'react-native';

import { useAppUpdate } from '../useAppUpdate';

const updates = jest.mocked(Updates);
const MIN = 60_000;
let onChange: (state: AppStateStatus) => void;
const remove = jest.fn();
/** The app comes back to the front after this many minutes. */
const comeBack = (minutes: number) => {
  jest.setSystemTime(Date.now() + minutes * MIN);
  return act(async () => onChange('active'));
};

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 21, 8) });
  jest.clearAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, listener: typeof onChange) => {
    onChange = listener;
    return { remove };
  }) as never);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('useAppUpdate', () => {
  it('looks for a new version when the app comes back an hour or more after the last look, and downloads it', async () => {
    updates.checkForUpdateAsync.mockResolvedValueOnce({ isAvailable: true } as never);
    await renderHook(() => useAppUpdate());
    await comeBack(59); // the launch looked by itself
    expect(updates.checkForUpdateAsync).not.toHaveBeenCalled();
    await comeBack(1);
    expect(updates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    expect(updates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
    await comeBack(59);
    expect(updates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
  });

  it('does not look when the app goes to the background, and downloads nothing when there is nothing new', async () => {
    await renderHook(() => useAppUpdate());
    jest.setSystemTime(Date.now() + 120 * MIN);
    await act(async () => onChange('background'));
    expect(updates.checkForUpdateAsync).not.toHaveBeenCalled();
    await comeBack(0);
    expect(updates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    expect(updates.fetchUpdateAsync).not.toHaveBeenCalled();
  });

  it('a failed look (offline) is silent, and the next return looks again', async () => {
    updates.checkForUpdateAsync.mockRejectedValueOnce(new Error('offline'));
    await renderHook(() => useAppUpdate());
    await comeBack(60);
    await comeBack(1);
    expect(updates.checkForUpdateAsync).toHaveBeenCalledTimes(2);
  });

  it('stops listening on unmount', async () => {
    const { unmount } = await renderHook(() => useAppUpdate());
    await unmount();
    expect(remove).toHaveBeenCalled();
  });
});
