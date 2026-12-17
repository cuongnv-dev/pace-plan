import { formatDate, formatDayMonth, formatFullDate } from '../formatDate';

describe('formatDate', () => {
  it('writes the weekday, day and month, without leading zeros', () => {
    expect(formatDate('2026-12-16')).toBe('Thứ Tư 16 tháng 12');
    expect(formatDate('2027-01-03')).toBe('Chủ Nhật 3 tháng 1');
    expect(formatDate('2027-01-04')).toBe('Thứ Hai 4 tháng 1');
  });
});

it('writes short dates with two digits', () => {
  expect(formatDayMonth('2027-01-03')).toBe('03/01');
  expect(formatFullDate('2027-04-20')).toBe('20/04/2027');
});
