import { describe, expect, it } from 'vitest';
import { longRunKm, overSplitT, qualityFastKm } from '../../src/index';

describe('longRunKm', () => {
  it('caps the long run at 30% of a week under 64 km', () => {
    expect(longRunKm({ weekKm: 50, eSlowSecPerKm: 360, longestRecentKm: 30 })).toBe(15);
  });

  it('caps it at 25% of a week from 64 km, or 150 min at the slow end of E', () => {
    expect(longRunKm({ weekKm: 80, eSlowSecPerKm: 360, longestRecentKm: 30 })).toBe(20);
    expect(longRunKm({ weekKm: 100, eSlowSecPerKm: 420, longestRecentKm: 30 })).toBe(21); // 21.4 km in 150 min
  });

  it('caps it at 110% of the longest run of the last 30 days', () => {
    expect(longRunKm({ weekKm: 50, eSlowSecPerKm: 360, longestRecentKm: 10 })).toBe(11);
  });

  it('rounds down to 0.5 km', () => {
    expect(longRunKm({ weekKm: 41, eSlowSecPerKm: 360, longestRecentKm: 30 })).toBe(12); // 12.3
    expect(longRunKm({ weekKm: 45, eSlowSecPerKm: 360, longestRecentKm: 30 })).toBe(13.5);
  });
});

describe('qualityFastKm', () => {
  it('limits T to 10% of the week', () => {
    expect(qualityFastKm('T', 40, 255)).toBe(4);
  });

  it('limits I to 8% of the week and 10 km', () => {
    expect(qualityFastKm('I', 50, 240)).toBe(4);
    expect(qualityFastKm('I', 150, 240)).toBe(10);
  });

  it('limits R to 5% of the week and 8 km', () => {
    expect(qualityFastKm('R', 200, 225)).toBe(8);
  });

  it('limits M to 20% of the week, 29 km and 110 min', () => {
    expect(qualityFastKm('M', 120, 300)).toBe(22);
    expect(qualityFastKm('M', 50, 300)).toBe(10);
  });

  it('returns null below the floor (T 3, I 2.4, R 1.6 km)', () => {
    expect(qualityFastKm('R', 20, 225)).toBeNull();
    expect(qualityFastKm('I', 29, 240)).toBeNull(); // 2.32
    expect(qualityFastKm('T', 29, 255)).toBeNull();
    expect(qualityFastKm('T', 30, 255)).toBe(3);
  });
});

describe('overSplitT', () => {
  it('allows exactly 30 min of T and refuses more', () => {
    expect(overSplitT(6, 300)).toBe(false);
    expect(overSplitT(6.1, 300)).toBe(true);
  });
});
