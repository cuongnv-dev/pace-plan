import { describe, expect, it } from 'vitest';
import { applyPostTestRecovery, easyRun, longRun, midPlanTest, qualitySession, weekPattern, type Session, type Week } from '../../src/index';

describe('weekPattern', () => {
  it('puts 2 Q at long+2 and long−3, rests the day after the long run first', () => {
    expect(weekPattern(6, 5, 2)).toEqual({ long: 6, q: [1, 3], easy: [2, 5] });
  });

  it('puts 1 Q 3 days after the long run', () => {
    expect(weekPattern(6, 3, 1)).toEqual({ long: 6, q: [2], easy: [3] });
  });

  it('fills a Phase I week with E runs only', () => {
    expect(weekPattern(5, 6, 0)).toEqual({ long: 5, q: [], easy: [0, 1, 2, 3, 4] });
    expect(weekPattern(6, 3, 0)).toEqual({ long: 6, q: [], easy: [1, 3] });
  });

  it('always has runs/week sessions, one per day, the long run apart from every Q', () => {
    for (let day = 0; day <= 6; day++) {
      for (const runs of [3, 4, 5, 6]) {
        for (const q of [0, 1, 2] as const) {
          const p = weekPattern(day as 0, runs, q);
          const all = [p.long, ...p.q, ...p.easy];
          expect(new Set(all).size).toBe(runs);
          for (const d of p.q) {
            expect(Math.min((d - p.long + 7) % 7, (p.long - d + 7) % 7)).toBeGreaterThanOrEqual(2);
          }
        }
      }
    }
  });
});

describe('midPlanTest', () => {
  it('tests an HM runner over 10K at the middle week, not before week 4', () => {
    expect(midPlanTest('HM', 12)).toEqual({ week: 6, distanceM: 10000 });
    expect(midPlanTest('HM', 8)).toEqual({ week: 4, distanceM: 10000 });
  });

  it('tests an FM runner over a half from 14 weeks, at least 6 weeks before the race', () => {
    expect(midPlanTest('FM', 16)).toEqual({ week: 8, distanceM: 21097.5 });
    expect(midPlanTest('FM', 14)).toEqual({ week: 7, distanceM: 21097.5 });
  });

  it('tests an FM runner under 14 weeks over 10K like HM, clamped to [4, N − 5] (owner 2026-12-12)', () => {
    expect(midPlanTest('FM', 10)).toEqual({ week: 5, distanceM: 10000 });
    expect(midPlanTest('FM', 8)).toEqual({ week: 4, distanceM: 10000 });
  });
});

const q = (date: string): Session => ({ date, kind: 'quality', steps: qualitySession('I', 4, 255) });
const week = (index: number, start: string, sessions: Session[]): Week => ({
  index, phase: 'III', start, days: 7, km: 40, recovery: false, taper: false, test: false, sessions,
});

describe('applyPostTestRecovery', () => {
  it('post-test recovery crosses the week boundary (HM test → 8 days without Q)', () => {
    const weeks = [
      week(7, '2027-01-18', [{ date: '2027-01-24', kind: 'test', steps: [] }]),
      week(8, '2027-01-25', [q('2027-01-26'), q('2027-01-28')]),
      week(9, '2027-02-01', [q('2027-02-02')]),
    ];
    const out = applyPostTestRecovery(weeks, '2027-01-24', 21097.5);
    const kinds = out.flatMap((w) => w.sessions.map((s) => `${s.date} ${s.kind}`));
    expect(kinds).toEqual(['2027-01-24 test', '2027-01-26 easy', '2027-01-28 easy', '2027-02-02 quality']);
    expect(out[1]?.sessions[0]?.steps).toEqual(easyRun(9.2, false));
  });

  it('keeps a Q 5 days after a 10K test (4 recovery days)', () => {
    const weeks = [week(5, '2027-01-04', [{ date: '2027-01-10', kind: 'test', steps: [] }]), week(6, '2027-01-11', [q('2027-01-14'), q('2027-01-15')])];
    const out = applyPostTestRecovery(weeks, '2027-01-10', 10000);
    expect(out[1]?.sessions.map((s) => s.kind)).toEqual(['easy', 'quality']);
  });

  it('takes the M out of an FM long run inside the recovery window (it counts as a Q)', () => {
    const weeks = [
      week(8, '2027-01-18', [{ date: '2027-01-24', kind: 'test', steps: [] }]),
      week(9, '2027-01-25', [{ date: '2027-01-31', kind: 'long', steps: longRun(20, { mKm: 5 }) }]),
    ];
    const out = applyPostTestRecovery(weeks, '2027-01-24', 21097.5);
    expect(out[1]?.sessions[0]).toEqual({ date: '2027-01-31', kind: 'long', steps: longRun(20, {}) });
  });
});
