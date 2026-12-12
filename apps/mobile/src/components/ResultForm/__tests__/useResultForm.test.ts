import { act, renderHook } from '@testing-library/react-native';

import { useResultForm } from '../useResultForm';

describe('useResultForm', () => {
  it('starts on 5K with no custom-km field and no errors', async () => {
    const { result } = await renderHook(() => useResultForm());
    expect(result.current.form.distance).toBe('5K');
    expect(result.current.form.showCustomKm).toBe(false);
    expect(result.current.form.distanceOptions.map((o) => o.label)).toEqual(['5K', '10K', 'HM', 'FM', 'Khác']);
  });

  it('shows the custom-km field when "custom" is picked', async () => {
    const { result } = await renderHook(() => useResultForm());
    await act(() => result.current.form.onDistanceChange('custom'));
    expect(result.current.form.showCustomKm).toBe(true);
  });

  it('calls onEdit on a real change, not when iOS re-sends the same text', async () => {
    const onEdit = jest.fn();
    const { result } = await renderHook(() => useResultForm({ onEdit }));
    await act(() => result.current.form.onDurationChange('19:17'));
    await act(() => result.current.form.onDurationChange('19:17'));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('returns the result on a valid submit, and shows then clears errors on an invalid one', async () => {
    const { result } = await renderHook(() => useResultForm());
    let read: ReturnType<typeof result.current.submit> = null;
    await act(() => {
      read = result.current.submit();
    });
    expect(read).toBeNull();
    expect(result.current.form.durationError).toBeTruthy();

    await act(() => result.current.form.onDurationChange('19:17'));
    expect(result.current.form.durationError).toBeUndefined();
    await act(() => {
      read = result.current.submit();
    });
    expect(read).toMatchObject({ ok: true, result: { distanceM: 5000, durationS: 1157 } });
  });
});
