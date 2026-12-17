import { fireEvent, render, screen } from '@testing-library/react-native';

import { ListRow, ZoneBadge } from '@/components';

describe('ListRow', () => {
  it('shows label, detail, value and a leading element', async () => {
    await render(<ListRow leading={<ZoneBadge zone="M" />} label="Marathon" detail="Pace mục tiêu" value="4:52 /km" />);
    expect(screen.getByText('M')).toBeOnTheScreen();
    expect(screen.getByText('Marathon')).toBeOnTheScreen();
    expect(screen.getByText('Pace mục tiêu')).toBeOnTheScreen();
    expect(screen.getByText('4:52 /km')).toBeOnTheScreen();
  });

  it('takes a spoken label from the caller (zone letter and pace in one phrase)', async () => {
    await render(<ListRow label="Marathon" value="4:52 /km" accessibilityLabel="Vùng M, Marathon, 4 phút 52 giây mỗi km" />);
    expect(screen.getByLabelText('Vùng M, Marathon, 4 phút 52 giây mỗi km')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('with onPress it is a button', async () => {
    const onPress = jest.fn();
    await render(<ListRow label="Sửa" accessibilityLabel="Sửa kết quả" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Sửa kết quả' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
