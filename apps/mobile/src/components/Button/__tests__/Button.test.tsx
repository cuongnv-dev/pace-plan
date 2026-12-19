import { render, screen, userEvent } from '@testing-library/react-native';

import { Button } from '@/components';

describe('Button', () => {
  it('is a button with its label and calls onPress', async () => {
    const onPress = jest.fn();
    await render(<Button label="Tính" onPress={onPress} />);
    await userEvent.press(screen.getByRole('button', { name: 'Tính' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('when disabled, says so and ignores presses', async () => {
    const onPress = jest.fn();
    await render(<Button label="Tính" onPress={onPress} disabled />);
    const button = screen.getByRole('button', { name: 'Tính' });
    expect(button).toBeDisabled();
    await userEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('while loading, shows a spinner, says it is busy and ignores presses', async () => {
    const onPress = jest.fn();
    await render(<Button label="Lưu" onPress={onPress} loading />);
    const button = screen.getByRole('button', { name: 'Lưu' });
    expect(button).toBeBusy();
    expect(button).toBeDisabled();
    expect(screen.container.queryAll((n) => n.type === 'ActivityIndicator')).toHaveLength(1);
    await userEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});
