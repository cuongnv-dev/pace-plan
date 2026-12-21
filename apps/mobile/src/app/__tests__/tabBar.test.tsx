import { render } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { dark } from '@/theme/themes';

import TabsLayout from '../(tabs)/_layout';

const mockTabs = jest.fn<null, [object]>(() => null);
jest.mock('expo-router/native-tabs', () => {
  const NativeTabs = (props: object) => mockTabs(props);
  return { NativeTabs: Object.assign(NativeTabs, { Trigger: Object.assign(() => null, { Label: () => null, Icon: () => null }) }) };
});

it('before iOS 26 the tab bar has our surface color, also at the end of a list; from iOS 26 it is the system\'s own (S3)', async () => {
  const version = jest.spyOn(Platform, 'Version', 'get').mockReturnValue('18.1');
  await render(<TabsLayout />);
  expect(mockTabs).toHaveBeenLastCalledWith(expect.objectContaining({ backgroundColor: dark.color.surface, disableTransparentOnScrollEdge: true }));
  version.mockReturnValue('27.0');
  await render(<TabsLayout />);
  expect(Object.keys(mockTabs.mock.lastCall?.[0] ?? {}).sort()).toEqual(['children', 'tintColor']);
});
