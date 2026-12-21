import { fireEvent, render, screen } from '@testing-library/react-native';

import { ListRow, ZoneBadge } from '@/components';

const mockSymbol = jest.fn<null, [{ name: string }]>(() => null);
jest.mock('expo-symbols', () => ({ SymbolView: (props: { name: string }) => mockSymbol(props) }));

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

  it('has a chevron as a button, unless it acts at once', async () => {
    const { rerender } = await render(<ListRow label="Trợ giúp" onPress={jest.fn()} />);
    expect(mockSymbol).toHaveBeenCalledWith(expect.objectContaining({ name: 'chevron.right' }));
    mockSymbol.mockClear();
    await rerender(<ListRow label="Đăng xuất" onPress={jest.fn()} chevron={false} />);
    expect(screen.getByRole('button', { name: 'Đăng xuất' })).toBeOnTheScreen();
    expect(mockSymbol).not.toHaveBeenCalled();
  });

  // iOS names the symbol ("Forward") in the phone's language, and React Native adds it to the label of the row.
  it.each([
    ['chevron.right', {}],
    ['checkmark.circle.fill', { selected: true }],
    ['circle', { selected: false }],
  ])('hides the symbol %s from VoiceOver', async (name, props) => {
    await render(<ListRow label="Trợ giúp" onPress={jest.fn()} {...props} />);
    expect(mockSymbol).toHaveBeenLastCalledWith(expect.objectContaining({ name, accessibilityElementsHidden: true }));
  });

  it('a row to pick shows and says whether it is picked, instead of a chevron', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<ListRow label="8 km" onPress={onPress} selected />);
    expect(mockSymbol).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'checkmark.circle.fill' }));
    expect(screen.getByRole('button', { name: '8 km' })).toBeSelected();
    await rerender(<ListRow label="8 km" onPress={onPress} selected={false} disabled />);
    expect(mockSymbol).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'circle' }));
    expect(screen.getByRole('button', { name: '8 km' })).not.toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: '8 km' }));
    expect(onPress).not.toHaveBeenCalled();
  });
});
