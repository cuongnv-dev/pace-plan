import { formatMinutes } from '../formatMinutes';

describe('formatMinutes', () => {
  it('writes minutes, hours and minutes, or whole hours', () => {
    expect(formatMinutes(45)).toBe('45 phút');
    expect(formatMinutes(150)).toBe('2 giờ 30 phút');
    expect(formatMinutes(120)).toBe('2 giờ');
  });
});
