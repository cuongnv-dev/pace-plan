import { describe, expect, it } from 'vitest';
import { peakKm, phaseLengths, weeklyKm } from '../../src/index';

const fullWeeks = (n: number) => Array.from({ length: n }, () => 7);

describe('weeklyKm', () => {
  const hm12 = phaseLengths(12, 'HM', false); // 3/3/3/3, taper 1

  it('climbs one step every 3 weeks; the step is min(1.6 km × runs, 16 km, 10%)', () => {
    const km = weeklyKm({ currentKm: 30, runsPerWeek: 5, goal: 'HM', lengths: hm12, weekDays: fullWeeks(12), testWeek: null });
    expect(km.slice(0, 7)).toEqual([30, 30, 30, 33, 33, 33, 36]);
  });

  it('holds the peak in Phase IV, then tapers to 60% for an HM race week', () => {
    const km = weeklyKm({ currentKm: 30, runsPerWeek: 5, goal: 'HM', lengths: hm12, weekDays: fullWeeks(12), testWeek: null });
    expect(peakKm(30, 5, 9)).toBe(36);
    expect(km.slice(9)).toEqual([36, 36, Math.floor(0.6 * 36)]);
  });

  it('caps every week by runs/week (3 runs → 45 km)', () => {
    const km = weeklyKm({ currentKm: 40, runsPerWeek: 3, goal: 'HM', lengths: hm12, weekDays: fullWeeks(12), testWeek: null });
    expect(Math.max(...km)).toBeLessThanOrEqual(45);
  });

  it('weekly km respects runs/week cap from a high start', () => {
    const km = weeklyKm({ currentKm: 70, runsPerWeek: 3, goal: 'FM', lengths: phaseLengths(16, 'FM', false), weekDays: fullWeeks(16), testWeek: null });
    expect(km.every((w) => w > 0 && w <= 45)).toBe(true);
  });

  it('keeps recovery weeks (4, 8, …) on the staircase (D2y: only Q is removed)', () => {
    const km = weeklyKm({ currentKm: 30, runsPerWeek: 5, goal: 'HM', lengths: hm12, weekDays: fullWeeks(12), testWeek: null });
    expect(km[3]).toBe(33);
    expect(km[7]).toBe(36);
  });

  it('tapers an FM by 85%, 75%, 50% of the peak week', () => {
    const fm20 = phaseLengths(20, 'FM', false); // taper 3
    const km = weeklyKm({ currentKm: 65, runsPerWeek: 4, goal: 'FM', lengths: fm20, weekDays: fullWeeks(20), testWeek: null });
    expect(km.slice(-3)).toEqual([55, 48, 32]); // peak 65 (cap): 55.25, 48.75, 32.5
  });

  it('makes the test week 80% of the week before, then returns to the staircase', () => {
    const km = weeklyKm({ currentKm: 30, runsPerWeek: 5, goal: 'HM', lengths: hm12, weekDays: fullWeeks(12), testWeek: 5 });
    expect(km.slice(3, 6)).toEqual([33, 26, 33]);
  });

  it('scales a partial week 1 by its days (4 days of 35 km → 20)', () => {
    const km = weeklyKm({ currentKm: 35, runsPerWeek: 5, goal: 'HM', lengths: phaseLengths(13, 'HM', false), weekDays: [4, ...fullWeeks(12)], testWeek: null });
    expect(km[0]).toBe(20);
    expect(km[1]).toBe(35);
  });

  it('scales a short race week by its days (race on Wednesday: 3/7 of 60% of 36)', () => {
    const km = weeklyKm({ currentKm: 30, runsPerWeek: 5, goal: 'HM', lengths: hm12, weekDays: [...fullWeeks(11), 3], testWeek: null });
    expect(km[11]).toBe(Math.floor((0.6 * 36 * 3) / 7));
  });

  it('never rises more than 10% over the highest of the previous 3 weeks (rounding included)', () => {
    for (const goal of ['HM', 'FM'] as const) {
      for (let n = 8; n <= 20; n++) {
        for (const runsPerWeek of [3, 4, 5, 6] as const) {
          for (let currentKm = 10; currentKm <= 100; currentKm += 5) {
            const km = weeklyKm({ currentKm, runsPerWeek, goal, lengths: phaseLengths(n, goal, false), weekDays: fullWeeks(n), testWeek: null });
            km.forEach((w, i) => {
              if (i === 0) return;
              const prev = Math.max(...km.slice(Math.max(0, i - 3), i));
              expect(w, `${goal} N=${n} runs=${runsPerWeek} km=${currentKm} week ${i + 1}`).toBeLessThanOrEqual(1.1 * prev + 1e-6);
            });
          }
        }
      }
    }
  });
});
