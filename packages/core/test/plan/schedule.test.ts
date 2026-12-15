import { describe, expect, it } from 'vitest';
import { applyPostRaceRecovery, easyRun, pacesForVdot, qualitySession, type Session, type Week } from '../../src/index';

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

  it('takes the M out of a long run with M inside the recovery window (it counts as a Q)', () => {
    const weeks = [
      week(8, '2027-01-18', [{ date: '2027-01-24', kind: 'race', steps: [] }]),
      week(9, '2027-01-25', [{ date: '2027-01-31', kind: 'long', steps: [{ zone: 'E', distanceM: 6000 }, { zone: 'M', distanceM: 5000 }, { zone: 'E', distanceM: 9000 }] }]),
    ];
    const out = applyPostRaceRecovery(weeks, '2027-01-24', 21097.5);
    expect(out[1]?.sessions[0]).toEqual({ date: '2027-01-31', kind: 'long', steps: easyRun(20, false) });
  });
});
