import { pacesForVdot } from '@paceplan/core';
import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { resolveStart } from '@/data/planDraft';

import { usePaceScreen } from '../usePaceScreen';

jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: jest.fn() }) }));

describe('usePaceScreen', () => {
  it('returns the accepted result range from core, formatted in Vietnamese', async () => {
    const { result } = await renderHook(() => usePaceScreen());
    expect(result.current.resultRange).toBe('Nhập kết quả một giải hoặc một lần chạy hết sức, từ 1,5 km đến 42,195 km, để tính pace tập.');
  });

  it('has no result until a valid calculation', async () => {
    const { result } = await renderHook(() => usePaceScreen());
    expect(result.current.result).toBeNull();
    await act(() => result.current.form.onDurationChange('19:17'));
    await act(() => result.current.onCalculate());
    expect(result.current.result?.vdot).toBe('52,0');
    expect(result.current.result?.warning).toBeUndefined();
  });

  it('takes its paces from the VDOT a plan of the same result starts from', async () => {
    const { result } = await renderHook(() => usePaceScreen());
    for (const duration of ['19:17', '22:41', '25:08', '28:30']) {
      await act(() => result.current.form.onDurationChange(duration));
      await act(() => result.current.onCalculate());
      const [min, sec] = duration.split(':').map(Number);
      const start = resolveStart(null, { distanceM: 5000, durationS: min * 60 + sec, date: '2026-12-16' } as never);
      expect(result.current.result?.paces).toEqual(pacesForVdot(start?.vdot ?? 0));
    }
  });

  it('formats the duration range error with the bounds from core', async () => {
    jest.useFakeTimers();
    const { result } = await renderHook(() => usePaceScreen());
    await act(() => result.current.form.onDurationChange('3:00'));
    await act(() => jest.advanceTimersByTime(1000)); // the typing pause
    expect(result.current.form.durationError).toMatch(/3:30.*6:00:00/);
    expect(result.current.canCalculate).toBe(false);
    jest.useRealTimers();
  });

  it('announces the result for VoiceOver, with the warning when there is one', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { result } = await renderHook(() => usePaceScreen());
    await act(() => result.current.form.onDurationChange('19:17'));
    await act(() => result.current.onCalculate());
    expect(announce).toHaveBeenLastCalledWith('VDOT ước tính 52,0. Bảng pace ở bên dưới.');
    const old = new Date();
    old.setDate(old.getDate() - 50);
    await act(() => result.current.form.onDateChange(old));
    await act(() => result.current.onCalculate());
    expect(announce).toHaveBeenLastCalledWith(expect.stringMatching(/^VDOT ước tính 52,0\. .*hơn 6 tuần/));
    announce.mockRestore();
  });

  it('formats each keystroke from the latest value, even before a re-render', async () => {
    const { result } = await renderHook(() => usePaceScreen());
    const { onDurationChange } = result.current.form;
    await act(() => {
      onDurationChange('1');
      onDurationChange('1');  // the native field still shows "1" when the next key lands
      onDurationChange('1:45'); // a colon typed by the runner is fine too
    });
    expect(result.current.form.duration).toBe('1:45');
    await act(() => {
      onDurationChange('1:4'); // backspace
      onDurationChange('1:'); // the stale closure would see the old prev here
    });
    expect(result.current.form.duration).toBe('1');
  });

  it('keeps the result when the field reports its unchanged text again (iOS does on blur)', async () => {
    const { result } = await renderHook(() => usePaceScreen());
    await act(() => result.current.form.onDurationChange('19:17'));
    await act(() => result.current.onCalculate());
    await act(() => result.current.form.onDurationChange('19:17'));
    expect(result.current.result?.vdot).toBe('52,0');
  });

  it('applies a type-then-undo burst that fires before a re-render', async () => {
    const { result } = await renderHook(() => usePaceScreen());
    await act(() => result.current.form.onDurationChange('19:17'));
    await act(() => {
      result.current.form.onDurationChange('19:175');
      result.current.form.onDurationChange('1:91:7');
    });
    expect(result.current.form.duration).toBe('19:17');
  });
});
