import { act, renderHook } from '@testing-library/react-native';

import { useResultForm } from '../useResultForm';

afterEach(() => jest.useRealTimers());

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

  it('is valid only with a full result, and shows a wrong time after a pause in typing', async () => {
    jest.useFakeTimers();
    const { result } = await renderHook(() => useResultForm());
    expect(result.current.valid).toBe(false);
    expect(result.current.submit()).toBeNull();
    await act(() => result.current.form.onDurationChange('19'));
    expect(result.current.form.durationError).toBeUndefined();
    await act(() => jest.advanceTimersByTime(1000));
    expect(result.current.form.durationError).toBeTruthy();
    await act(() => result.current.form.onDurationChange('19:17'));
    expect(result.current.form.durationError).toBeUndefined();
    expect(result.current.valid).toBe(true);
    expect(result.current.submit()).toMatchObject({ ok: true, result: { distanceM: 5000, durationS: 1157 } });
  });

  it('starts from the given values and keeps the default of the others', async () => {
    const date = new Date(2026, 11, 13);
    const { result } = await renderHook(() => useResultForm({ initial: { distance: 'HM', date } }));
    expect(result.current.form).toMatchObject({ distance: 'HM', date, duration: '' });
  });
});
