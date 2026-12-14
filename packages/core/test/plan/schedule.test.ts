import { describe, expect, it } from 'vitest';
import { applyPostRaceRecovery, easyRun, longRun, pacesForVdot, qualitySession, weekPattern, type Session, type Week } from '../../src/index';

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

const q = (date: string): Session => ({ date, kind: 'quality', steps: qualitySession('I', 4, pacesForVdot(50)) });
const week = (index: number, start: string, sessions: Session[]): Week => ({
  index, phase: 'III', start, days: 7, km: 40, recovery: false, taper: false, sessions,
});

describe('applyPostRaceRecovery', () => {
  it('after a race, 1 E day per 3 km crosses the week boundary (HM → 8 days without Q; DANIELS p309)', () => {
    const weeks = [
      week(7, '2027-01-18', [{ date: '2027-01-24', kind: 'race', steps: [] }]),
      week(8, '2027-01-25', [q('2027-01-26'), q('2027-01-28')]),
      week(9, '2027-02-01', [q('2027-02-02')]),
    ];
    const out = applyPostRaceRecovery(weeks, '2027-01-24', 21097.5);
    const kinds = out.flatMap((w) => w.sessions.map((s) => `${s.date} ${s.kind}`));
    expect(kinds).toEqual(['2027-01-24 race', '2027-01-26 easy', '2027-01-28 easy', '2027-02-02 quality']);
    expect(out[1]?.sessions[0]?.steps).toEqual(easyRun(8, false)); // 4 km I + 2 km warm-up + 2 km cool-down (VDOT 50)
  });

  it('keeps a Q 5 days after a 10K race (4 recovery days)', () => {
    const weeks = [week(5, '2027-01-04', [{ date: '2027-01-10', kind: 'race', steps: [] }]), week(6, '2027-01-11', [q('2027-01-14'), q('2027-01-15')])];
    const out = applyPostRaceRecovery(weeks, '2027-01-10', 10000);
    expect(out[1]?.sessions.map((s) => s.kind)).toEqual(['easy', 'quality']);
  });

  it('takes the M out of an FM long run inside the recovery window (it counts as a Q)', () => {
    const weeks = [
      week(8, '2027-01-18', [{ date: '2027-01-24', kind: 'race', steps: [] }]),
      week(9, '2027-01-25', [{ date: '2027-01-31', kind: 'long', steps: longRun(20, { mKm: 5 }) }]),
    ];
    const out = applyPostRaceRecovery(weeks, '2027-01-24', 21097.5);
    expect(out[1]?.sessions[0]).toEqual({ date: '2027-01-31', kind: 'long', steps: longRun(20, {}) });
  });
});
