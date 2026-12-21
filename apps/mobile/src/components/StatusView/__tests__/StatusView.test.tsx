import { render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { StatusView } from '@/components';

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

it('announces a failed load, each time it fails, and not the loading', async () => {
  const { rerender } = await render(<StatusView status="loading" onRetry={jest.fn()} />);
  expect(announce).not.toHaveBeenCalled();
  await rerender(<StatusView status="error" onRetry={jest.fn()} />);
  expect(announce.mock.calls).toEqual([['Không tải được dữ liệu. Kiểm tra mạng rồi thử lại.']]);
  await rerender(<StatusView status="loading" onRetry={jest.fn()} />);
  await rerender(<StatusView status="error" onRetry={jest.fn()} />);
  expect(announce).toHaveBeenCalledTimes(2);
});
