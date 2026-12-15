import { describe, expect, it } from 'vitest';
import { levelAt } from '../../src/index';

describe('levelAt', () => {
  it('climbs one step every 4 weeks (DANIELS p85, p302)', () => {
    expect([1, 4, 5, 8, 9].map((w) => levelAt(50, 5, w))).toEqual([50, 50, 55, 55, 60]);
  });

  it('steps by min(1.6 km x runs, 16 km, 10% of the level)', () => {
    expect(levelAt(30, 5, 5)).toBe(33); // 10% = 3 < 8
    expect(levelAt(80, 6, 5)).toBe(88); // 10% = 8 < 9.6
    expect(levelAt(60, 4, 5)).toBe(65); // 6.4 / 6 -> 66, cut at the 65 km cap
  });

  it('stops growing at the runs/week cap (3 runs -> 45 km)', () => {
    expect([5, 9, 13, 17].map((w) => levelAt(40, 3, w))).toEqual([44, 45, 45, 45]);
  });

  it('keeps a runner above the runs/week cap at their km; the cap only limits growth (owner Q-a1, 2026-12-14)', () => {
    expect(levelAt(150, 6, 17)).toBe(150);
    expect(levelAt(105, 6, 5)).toBe(110); // step 9.6 → 114.6, cut at the 110 km cap
    expect(levelAt(40, 3, 9)).toBe(45);
  });
});
