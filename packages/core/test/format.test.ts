import { describe, expect, it } from 'vitest';
import { formatKm } from '../src/index';

describe('formatKm', () => {
  it('writes km with a decimal comma, up to 3 decimals', () => {
    expect(formatKm(1500)).toBe('1,5');
    expect(formatKm(42195)).toBe('42,195');
    expect(formatKm(21097.5)).toBe('21,098');
  });

  it('drops trailing zeros on whole km', () => {
    expect(formatKm(10000)).toBe('10');
  });

  it('never adds a thousands separator (1.000 would read as 1 km)', () => {
    expect(formatKm(1_000_000)).toBe('1000');
    expect(formatKm(999_999.5)).toBe('1000');
    expect(formatKm(1_234_567)).toBe('1234,567');
  });

  it('writes zero as 0', () => {
    expect(formatKm(0)).toBe('0');
  });
});
