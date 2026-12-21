import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { StatusBarBackground } from '@/components';

describe('StatusBarBackground (S4)', () => {
  it.each([
    ['18.1', 1],
    ['26.0', 0], // the system blurs what scrolls under the status bar
    ['27.0', 0],
  ])('iOS %s: %d', async (version, shown) => {
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue(version);
    await render(<StatusBarBackground />);
    expect(screen.queryAllByTestId('status-bar-background', { includeHiddenElements: true })).toHaveLength(shown);
  });
});
