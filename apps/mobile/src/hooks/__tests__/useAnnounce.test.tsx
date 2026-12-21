import { renderHook } from '@testing-library/react-native';
import { NavigationContext } from 'expo-router/react-navigation';
import type { ComponentProps, ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useAnnounce } from '../useAnnounce';

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
beforeEach(() => announce.mockClear());

const show = (text: string | null, wrapper?: (p: { children: ReactNode }) => ReactNode) =>
  renderHook((said: string | null) => useAnnounce(said), { initialProps: text, wrapper });

it('announces a text once when it appears, and again only after it was gone', async () => {
  const { rerender } = await show(null);
  expect(announce).not.toHaveBeenCalled();
  await rerender('Lỗi');
  await rerender('Lỗi');
  expect(announce.mock.calls).toEqual([['Lỗi']]);
  await rerender(null);
  await rerender('Lỗi');
  expect(announce).toHaveBeenCalledTimes(2);
});

it('is silent on a screen that is not in front, also when that screen comes back with the same text', async () => {
  let focused = false;
  const navigation = { isFocused: () => focused } as ComponentProps<typeof NavigationContext>['value'];
  const { rerender } = await show('Lỗi', ({ children }) => <NavigationContext value={navigation}>{children}</NavigationContext>);
  focused = true;
  await rerender('Lỗi');
  expect(announce).not.toHaveBeenCalled();
  await rerender('Lỗi khác');
  expect(announce.mock.calls).toEqual([['Lỗi khác']]);
});
