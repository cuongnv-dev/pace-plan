import { pacesForVdot } from '@paceplan/core';
import { renderHook } from '@testing-library/react-native';

import { useZoneTable } from '../useZoneTable';

describe('useZoneTable', () => {
  it('gives one row per zone, E to R, with its name and purpose', async () => {
    const { result } = await renderHook(() => useZoneTable(pacesForVdot(50)));
    expect(result.current.map((r) => r.zone)).toEqual(['E', 'M', 'T', 'I', 'R']);
    expect(result.current[0]?.name).toBe('Easy');
    expect(result.current[0]?.detail).toMatch(/km\/h · Chạy nhẹ, xây nền aerobic và hồi phục\.$/);
  });

  it('speaks ranges with "đến" so VoiceOver does not read the dash as minus', async () => {
    const { result } = await renderHook(() => useZoneTable(pacesForVdot(50)));
    expect(result.current[0]?.accessibilityLabel).toMatch(/phút \d+ giây đến \d+ phút/);
    expect(result.current[0]?.accessibilityLabel).not.toMatch(/–/);
  });
});
