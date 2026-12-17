import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { useToday } from '../useToday';

beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 16, 23, 50) }));
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('useToday', () => {
  it('reads the local date again when the app comes to the front, and stops listening on unmount', async () => {
    const remove = jest.fn();
    const listen = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove } as never);
    const { result, unmount } = await renderHook(() => useToday());
    expect(result.current).toBe('2026-12-16');
    const onChange = listen.mock.calls[0]?.[1];

    jest.setSystemTime(new Date(2026, 11, 17, 6, 0));
    await act(async () => onChange?.('background'));
    expect(result.current).toBe('2026-12-16');
    await act(async () => onChange?.('active'));
    expect(result.current).toBe('2026-12-17');

    await unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
