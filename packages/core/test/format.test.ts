import { describe, expect, it } from 'vitest';
import { formatKm, formatMinSec, formatOneDecimal, formatPace, speedKmh } from '../src/index';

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

describe('formatPace', () => {
  it('writes m:ss/km', () => {
    expect(formatPace(312)).toBe('5:12/km');
    expect(formatPace(245)).toBe('4:05/km');
  });

  it('rounds to whole seconds before splitting, never 4:60 (Review Focus 2)', () => {
    expect(formatPace(299.6)).toBe('5:00/km');
    expect(formatPace(299.4)).toBe('4:59/km');
  });
});

describe('speedKmh', () => {
  it('gives km/h to one decimal', () => {
    expect(speedKmh(300)).toBe(12);
    expect(speedKmh(312)).toBe(11.5);
  });
});

describe('formatOneDecimal', () => {
  it('writes one decimal with a comma', () => {
    expect(formatOneDecimal(52)).toBe('52,0');
    expect(formatOneDecimal(11.538)).toBe('11,5');
    expect(formatOneDecimal(39.96)).toBe('40,0');
  });
});

describe('formatMinSec', () => {
  it('writes m:ss without a unit, rounding first', () => {
    expect(formatMinSec(312)).toBe('5:12');
    expect(formatMinSec(299.6)).toBe('5:00');
  });
});
