import { render, screen, within } from '@testing-library/react-native';

import { SessionCard, type SessionCardProps } from '../SessionCard';

const card: SessionCardProps = {
  title: 'Repetition (R)',
  date: 'Thứ Hai 4 tháng 1',
  km: '8 km',
  tags: ['Có thể bỏ qua'],
  time: 'Khoảng 45 phút – 55 phút',
  parts: [
    { title: 'Khởi động', lines: [{ zone: 'E', name: 'Easy', text: '2 km', rest: null, pace: '5:12–5:58/km' }] },
    {
      title: 'Phần chính',
      lines: [
        { zone: 'R', name: 'Repetition', text: '2 × 200 m', rest: 'Chạy nhẹ 200 m giữa các lần', pace: '3:32/km', times: 3, blockLines: 2 },
        { zone: 'E', name: 'Easy', text: '400 m', rest: null, pace: '5:12–5:58/km' },
      ],
    },
    { title: 'Thả lỏng', lines: [{ zone: 'W', name: null, text: '5 phút', rest: null, pace: null }] },
  ],
};

describe('SessionCard', () => {
  it('reads the heading as one phrase', async () => {
    await render(<SessionCard {...card} />);
    expect(screen.getByRole('header', { name: 'Repetition (R), Thứ Hai 4 tháng 1, 8 km, Khoảng 45 phút đến 55 phút, Có thể bỏ qua' })).toBeOnTheScreen();
  });

  it('keeps a number and its unit on one line', async () => {
    await render(<SessionCard {...card} />);
    expect(screen.getByText('2 × 200 m').props.children).toBe('2 × 200\u00a0m');
  });

  it('keeps only the lines of the repeated block under its label', async () => {
    await render(<SessionCard {...card} />);
    expect(screen.getByLabelText('Chạy tổng cộng 3 lượt, mỗi lượt gồm 2 dòng tiếp theo')).toHaveTextContent('Chạy tổng cộng 3 lượt');
    const block = within(screen.getByTestId('session-block'));
    expect(block.getByText('2 × 200 m')).toBeOnTheScreen();
    expect(block.getByText('400 m')).toBeOnTheScreen();
    expect(block.queryByText('2 km')).toBeNull();
    expect(block.queryByText('Đi bộ 5 phút')).toBeNull();
  });

  it('shows a zone badge on every line but walking, each line one phrase', async () => {
    await render(<SessionCard {...card} />);
    expect(screen.getAllByText(/^[EMTIR]$/).map((n) => n.props.children)).toEqual(['E', 'R', 'E']);
    expect(screen.getByText(/Repetition\s+Chạy nhẹ 200 m giữa các lần/)).toBeOnTheScreen();
    expect(screen.getByLabelText('R, Repetition, 2 lần 200 m, Chạy nhẹ 200 m giữa các lần, 3 phút 32 giây mỗi km')).toBeOnTheScreen();
  });

  it('heads each part', async () => {
    await render(<SessionCard {...card} />);
    for (const name of ['Khởi động', 'Phần chính', 'Thả lỏng']) expect(screen.getByRole('header', { name })).toBeOnTheScreen();
    expect(screen.getByLabelText('Đi bộ 5 phút')).toBeOnTheScreen();
    expect(screen.getByLabelText('E, Easy, 400 m, 5 phút 12 giây đến 5 phút 58 giây mỗi km')).toBeOnTheScreen();
  });
});
