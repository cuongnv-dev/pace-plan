import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { toIsoDate } from '@/i18n/isoDate';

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

  it('left open overnight, it takes a race of the new day', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 16, 23, 50) });
    const listen = jest.mocked(AppState.addEventListener); // a mock already, in React Native's own Jest setup
    listen.mockClear();
    const { result } = await renderHook(() => useResultForm());
    expect([result.current.form.maxDate, result.current.form.date].map(toIsoDate)).toEqual(['2026-12-16', '2026-12-16']);

    jest.setSystemTime(new Date(2026, 11, 17, 6, 0));
    await act(async () => listen.mock.calls.forEach(([, onChange]) => onChange('active')));
    expect(toIsoDate(result.current.form.maxDate)).toBe('2026-12-17');
    await act(() => result.current.form.onDurationChange('19:17'));
    await act(() => result.current.form.onDateChange(new Date(2026, 11, 17, 23, 50)));
    expect(result.current.valid).toBe(true);
    expect(result.current.submit()).toMatchObject({ ok: true, result: { date: '2026-12-17' } });
  });
});
