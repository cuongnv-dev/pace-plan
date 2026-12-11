import { renderHook } from '@testing-library/react-native';

import { usePaceScreen } from '../usePaceScreen';

describe('usePaceScreen', () => {
  it('returns the accepted result range from core, formatted in Vietnamese', async () => {
    const { result } = await renderHook(() => usePaceScreen());
    expect(result.current.resultRange).toBe('Nhập kết quả từ 1,5 km đến 42,195 km');
  });
});
