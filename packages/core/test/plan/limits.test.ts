import { describe, expect, it } from 'vitest';
import { longestRecentKm, longRunKm, zoneLimitKm, type FmPlanId, type Session } from '../../src/index';

describe('longRunKm', () => {
  it('caps the printed long runs of FM plans at 150 min only: no share of the week, no 110% (owner 2026-12-20)', () => {
    const cap = (fmPlan: FmPlanId, weekKm = 50, eSlowSecPerKm = 330, longestRecentKm = 10) => longRunKm({ goal: 'FM', fmPlan, weekKm, eSlowSecPerKm, longestRecentKm });
    for (const id of ['2Q', 'cycle4', 'final12', 'final18', 'final18Time'] as const) expect(cap(id), id).toBe(27); // 27.3 km in 150 min
    expect(cap('2Q', 50, 420)).toBe(21); // 21.4 km in 150 min
    expect(cap('cycle5', 64, 330, 40)).toBe(16); // Table 14.5 prints no size: 25%
  });

  it('HM: 25% of the week and 120 min at E slow (150 min in Phase I), whatever the longest recent run (DANIELS Ch.13 p301, p303)', () => {
    expect(longRunKm({ goal: 'HM', weekKm: 50, eSlowSecPerKm: 360, longestRecentKm: 30 })).toBe(12.5);
    expect(longRunKm({ goal: 'HM', weekKm: 50, eSlowSecPerKm: 360, longestRecentKm: 6 })).toBe(12.5);
    expect(longRunKm({ goal: 'HM', weekKm: 120, eSlowSecPerKm: 360, longestRecentKm: 10 })).toBe(20);
    expect(longRunKm({ goal: 'HM', weekKm: 120, eSlowSecPerKm: 360, longestRecentKm: 10, hmPhaseI: true })).toBe(25);
  });

  it('caps the long run at 30% of a week under 64 km', () => {
    expect(longRunKm({ goal: 'FM', weekKm: 50, eSlowSecPerKm: 360, longestRecentKm: 30 })).toBe(15);
  });

  it('holds 150 min at the slow end of E in a week under 64 km too (owner 2026-12-21)', () => {
    expect(longRunKm({ goal: 'FM', fmPlan: 'cycle5', weekKm: 63, eSlowSecPerKm: 494, longestRecentKm: 30 })).toBe(18); // VDOT 30: 18.2 km in 150 min, 30% is 18.9
  });

  it('caps it at 25% of a week from 64 km, or 150 min at the slow end of E', () => {
    expect(longRunKm({ goal: 'FM', weekKm: 80, eSlowSecPerKm: 360, longestRecentKm: 30 })).toBe(20);
    expect(longRunKm({ goal: 'FM', weekKm: 100, eSlowSecPerKm: 420, longestRecentKm: 30 })).toBe(21); // 21.4 km in 150 min
  });

  it('caps it at 110% of the longest run of the last 6 weeks', () => {
    expect(longRunKm({ goal: 'FM', weekKm: 50, eSlowSecPerKm: 360, longestRecentKm: 10 })).toBe(11);
  });

  it('rounds down to 0.5 km', () => {
    expect(longRunKm({ goal: 'FM', weekKm: 41, eSlowSecPerKm: 360, longestRecentKm: 30 })).toBe(12); // 12.3
    expect(longRunKm({ goal: 'FM', weekKm: 45, eSlowSecPerKm: 360, longestRecentKm: 30 })).toBe(13.5);
  });
});

describe('zoneLimitKm', () => {
  it('limits T to 10% of the week', () => {
    expect(zoneLimitKm('T', 40, 255)).toBe(4);
  });

  it('limits I to 8% of the week and 10 km', () => {
    expect(zoneLimitKm('I', 50, 240)).toBe(4);
    expect(zoneLimitKm('I', 150, 240)).toBe(10);
  });

  it('limits R to 5% of the week and 8 km', () => {
    expect(zoneLimitKm('R', 200, 225)).toBe(8);
  });

  it('limits M to 30% of a week under 64 km, else 20% and 29 km; always 110 min (DANIELS p88, p354)', () => {
    expect(zoneLimitKm('M', 50, 300)).toBe(15);
    expect(zoneLimitKm('M', 80, 300)).toBe(16);
    expect(zoneLimitKm('M', 120, 300)).toBe(22);
    expect(zoneLimitKm('M', 200, 240)).toBe(27.5);
  });

  it('limits T to 10% of the week and 24 km (DANIELS p354)', () => {
    expect(zoneLimitKm('T', 300, 200)).toBe(24);
  });
});

describe('longestRecentKm', () => {
  const run = (date: string, km: number): Session => ({ date, kind: 'long', steps: [{ zone: 'E', distanceM: km * 1000 }] });
  const input = { today: '2027-01-01', longestRunKm: 8 };

  it('counts runs of the 6 weeks (42 days) before the date, and the input run within 6 weeks of today (spec 7.3)', () => {
    expect(longestRecentKm([run('2027-01-20', 12)], '2027-03-03', input)).toBe(12); // 42 days before
    expect(longestRecentKm([run('2027-01-19', 12)], '2027-03-03', input)).toBe(8); // 43 days: the input's run alone
    expect(longestRecentKm([], '2027-02-12', input)).toBe(8); // 42 days after today
    expect(longestRecentKm([run('2027-01-10', 6)], '2027-02-12', input)).toBe(8);
  });
});
