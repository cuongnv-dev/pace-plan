import { act, render, screen } from '@testing-library/react-native';
import { Keyboard, Text, type KeyboardEventName } from 'react-native';

import { ActionBar } from '../ActionBar';

it('drops the bottom inset while the keyboard covers it', async () => {
  const on: Partial<Record<KeyboardEventName, () => void>> = {};
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, fn) => {
    on[name] = fn as () => void;
    return { remove: jest.fn() } as unknown as ReturnType<typeof Keyboard.addListener>;
  });
  await render(<ActionBar><Text>Tính</Text></ActionBar>);
  const bottomEdge = () => (screen.root?.props.edges as { bottom: string }).bottom;
  expect(bottomEdge()).toBe('additive');
  await act(() => on.keyboardWillShow?.());
  expect(bottomEdge()).toBe('off');
  await act(() => on.keyboardWillHide?.());
  expect(bottomEdge()).toBe('additive');
  jest.restoreAllMocks();
});
