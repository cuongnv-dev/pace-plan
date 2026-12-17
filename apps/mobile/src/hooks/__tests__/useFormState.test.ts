import { act, renderHook } from '@testing-library/react-native';

import { useFormState } from '../useFormState';

type Values = { km: string; longest: string; canRun: boolean | null; date: Date };
const start = (): Values => ({ km: '', longest: '45', canRun: null, date: new Date(2026, 11, 11) });

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('useFormState', () => {
  it('shows an error one second after the last key, not while typing in the field or one it depends on', async () => {
    const { result } = await renderHook(() => useFormState<Values>(start));
    expect(result.current.showsError('longest', 'km')).toBe(true); // filled before (a draft): shown at once
    await act(() => result.current.edit({ km: '4' }, 'km'));
    await act(() => jest.advanceTimersByTime(900));
    await act(() => result.current.edit({ km: '40' }, 'km')); // the pause starts again
    await act(() => jest.advanceTimersByTime(900));
    expect(result.current.isTyping('km')).toBe(true);
    expect(result.current.isTyping('longest')).toBe(false);
    expect(result.current.showsError('km')).toBe(false);
    expect(result.current.showsError('longest', 'km')).toBe(false);
    expect(result.current.showsError('longest')).toBe(true);
    await act(() => jest.advanceTimersByTime(100));
    expect(result.current.showsError('km')).toBe(true);
    expect(result.current.showsError('longest', 'km')).toBe(true);
  });

  it('shows none on an empty field; a chip ends the typing at once', async () => {
    const { result } = await renderHook(() => useFormState<Values>(start));
    expect(result.current.showsError('km')).toBe(false);
    expect(result.current.showsError('canRun')).toBe(false);
    await act(() => result.current.edit({ km: '500' }, 'km'));
    await act(() => result.current.edit({ canRun: false }));
    expect(result.current.showsError('km')).toBe(true);
    expect(result.current.showsError('canRun')).toBe(true);
  });

  it('ignores the unchanged text iOS re-sends on blur, and an equal date in a new Date', async () => {
    const onEdit = jest.fn();
    const { result } = await renderHook(() => useFormState<Values>(start, onEdit));
    await act(() => result.current.edit({ longest: '45' }, 'longest'));
    await act(() => result.current.edit({ date: new Date(2026, 11, 11) }));
    expect(onEdit).not.toHaveBeenCalled();
    expect(result.current.isTyping('longest')).toBe(false);
  });

  it('keeps every change made before a re-render', async () => {
    const onEdit = jest.fn();
    const { result } = await renderHook(() => useFormState<Values>(start, onEdit));
    await act(() => {
      const { edit, getValues } = result.current;
      edit({ km: '5' }, 'km');
      edit({ km: `${getValues().km}0` }, 'km');
      edit({ longest: '20' }, 'longest');
    });
    expect(result.current.values).toMatchObject({ km: '50', longest: '20' });
    expect(onEdit).toHaveBeenLastCalledWith(expect.objectContaining({ km: '50', longest: '20' }));
  });
});
