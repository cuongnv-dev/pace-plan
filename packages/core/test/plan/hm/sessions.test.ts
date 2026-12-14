import { describe, expect, it } from 'vitest';
import {
  hmSession, kmForMinutes, pacesForVdot, QUALITY_LIMITS, raceTimeForVdot, sessionKm, zoneKm, zoneLimitKm,
  type HmCode, type HmCtx, type Session, type Step,
} from '../../../src/index';

const ctx = (vdot: number, weekKm: number, longCapKm: number): HmCtx => ({ vdot, weekKm, longCapKm, paces: pacesForVdot(vdot) });
const BIG = ctx(50, 60, 15);
const SMALL = ctx(30, 20, 5);
const CODES: HmCode[] = ['L', 'L22', 'M', 'M60', 'R', 'TR', 'T', 'TcR', 'H', 'I', 'MTM', 'TET', 'ET', 'EMT', 'TIR', 'T5', 'T10', 'E90', 'T1600x3'];
const LONG_CODES: HmCode[] = ['L', 'L22', 'MTM', 'EMT', 'E90'];

const asSession = (steps: Step[]): Session => ({ date: '2027-01-01', kind: 'quality', steps });
const km = (steps: Step[]) => steps.reduce((sum, st) => sum + (((st.distanceM ?? 0) * (st.repeat ?? 1)) + (st.recoveryM ?? 0) * ((st.repeat ?? 1) - 1)) / 1000, 0);
const minutesAt = (kmRun: number, pace: number) => (kmRun * pace) / 60;
const EPS = 1e-6;

describe('hmSession', () => {
  for (const c of [BIG, SMALL]) {
    for (const code of CODES) {
      it(`${code} at VDOT ${c.vdot}, ${c.weekKm} km: every zone within its cap, continuous T ≤ 20 min`, () => {
        const s = hmSession(code, c);
        if (s.kind === 'easy') return;
        const session = asSession(s.steps);
        for (const zone of ['M', 'T', 'I', 'R'] as const) {
          expect(zoneKm(session, zone), `${code} ${zone}`).toBeLessThanOrEqual(zoneLimitKm(zone, c.weekKm, c.paces[zone]) + EPS);
        }
        for (const st of s.steps.filter((x) => x.zone === 'T' && !x.repeat)) {
          expect(minutesAt((st.distanceM ?? 0) / 1000, c.paces.T)).toBeLessThanOrEqual(QUALITY_LIMITS.T.maxContinuousMinutes + EPS);
        }
        if (s.kind === 'long') expect(km(s.steps), `${code} long ≤ cap`).toBeLessThanOrEqual(c.longCapKm + EPS);
        expect(LONG_CODES.includes(code) ? 'long' : 'quality').toBe(s.kind);
      });
    }
  }

  it('gives a plain long run of the cap for L', () => {
    expect(hmSession('L', BIG)).toEqual({ kind: 'long', steps: [{ zone: 'E', distanceM: 15000 }] });
  });

  it('caps the week-22 long run at 20% of the week and 110 min (DANIELS Ch.13)', () => {
    expect(hmSession('L22', ctx(50, 60, 15))).toEqual({ kind: 'long', steps: [{ zone: 'E', distanceM: 12000 }] });
  });

  it('wraps quality sessions in a 10-min warm-up and cool-down, never the long-run day sessions', () => {
    const t = hmSession('T', BIG);
    expect(t.kind === 'quality' && t.steps[0]).toEqual(t.kind === 'quality' && t.steps.at(-1));
    expect(t.kind === 'quality' && t.steps[0]?.zone).toBe('E');
    const mtm = hmSession('MTM', BIG);
    expect(mtm.kind === 'long' && mtm.steps.filter((st) => st.zone === 'E')).toHaveLength(1);
  });

  it('M day: 10% of the week, at least 6 km, else an E + strides day (DANIELS p303, owner 2026-12-14)', () => {
    const m = hmSession('M', ctx(50, 70, 17));
    expect(m.kind === 'quality' && zoneKm(asSession(m.steps), 'M')).toBe(7);
    expect(hmSession('M', ctx(50, 50, 12))).toEqual({ kind: 'easy' });
  });

  it('I: 400 m reps at VDOT 30 (1000 m would take over 5 min)', () => {
    const i = hmSession('I', ctx(30, 50, 12));
    expect(i.kind === 'quality' && i.steps[1]).toMatchObject({ zone: 'I', distanceM: 400 });
  });

  it('R: reps by the rep-length rule, 200 m at VDOT 30', () => {
    const r = hmSession('R', ctx(30, 50, 12));
    expect(r.kind === 'quality' && r.steps[1]).toMatchObject({ zone: 'R', distanceM: 200, recoveryM: 200 });
    expect(hmSession('R', SMALL)).toEqual({ kind: 'easy' }); // 1 km < 1.6 km floor
  });

  it('TET, ET, M and M60 never exceed the long-run cap: E is cut first, keeping the warm-up (owner 2026-12-14)', () => {
    const km = (x: ReturnType<typeof hmSession>) => (x.kind === 'easy' ? 0 : sessionKm({ date: '2027-01-01', kind: x.kind, steps: x.steps }));
    for (const code of ['TET', 'ET', 'M', 'M60'] as const) {
      for (const [weekKm, longCap] of [[96, 22], [60, 15], [50, 12.5]] as const) {
        expect(km(hmSession(code, ctx(52, weekKm, longCap))), `${code} ${weekKm} km`).toBeLessThanOrEqual(longCap + 1e-6);
      }
    }
    const tet = hmSession('TET', ctx(52, 96, 22));
    expect(tet.kind === 'quality' && zoneKm({ date: '2027-01-01', kind: 'quality', steps: tet.steps }, 'T')).toBeGreaterThanOrEqual(9); // T kept
    const et = hmSession('ET', ctx(52, 96, 22));
    expect(et.kind === 'quality' && et.steps[0]?.distanceM).toBeGreaterThanOrEqual(kmForMinutes(10, pacesForVdot(52).E.slow) * 1000);
  });

  it('TR: half the T cap and half the R cap; combo floors T 1.6 km, R 0.8 km (DANIELS p308, wk 7)', () => {
    const tr = hmSession('TR', BIG); // T 3 km, R 1.5 km
    expect(tr.kind === 'quality' && tr.steps.slice(1, 3)).toEqual([
      { zone: 'T', distanceM: 3000 },
      { zone: 'R', distanceM: 200, repeat: 7, recoveryM: 200 },
    ]);
    const small = hmSession('TR', ctx(50, 40, 10)); // T 2 km, R 1 km: the book's smallest TR shape
    expect(small.kind === 'quality' && small.steps.slice(1, 3)).toEqual([
      { zone: 'T', distanceM: 2000 },
      { zone: 'R', distanceM: 200, repeat: 5, recoveryM: 200 },
    ]);
    expect(hmSession('TR', ctx(50, 30, 7))).toEqual({ kind: 'easy' }); // T 1.5 < 1.6, R 0.75 < 0.8
    const big = hmSession('TR', ctx(50, 80, 18)); // T 4 km, R 2 km
    expect(big.kind === 'quality' && big.steps.find((st) => st.zone === 'R')).toMatchObject({ distanceM: 200, recoveryM: 200 });
    expect(hmSession('TR', SMALL)).toEqual({ kind: 'easy' });
  });

  it('T: a short T runs continuously instead of losing km to whole 1600 m reps', () => {
    const t = hmSession('TR', BIG); // T 3 km: one 1600 m rep would drop 1.4 km
    expect(t.kind === 'quality' && t.steps[1]).toEqual({ zone: 'T', distanceM: 3000 });
  });

  it('H: 3-min reps at I effort, total ≤ the time of min(10 km, 8%) at 5K race pace (DANIELS p306)', () => {
    const h = hmSession('H', BIG);
    const main = h.kind === 'quality' ? h.steps[1] : undefined;
    expect(main).toMatchObject({ zone: 'I', durationS: 180, recoveryS: 120 });
    const fiveKPace = raceTimeForVdot(5000, 50) / 5;
    expect((main?.durationS ?? 0) * (main?.repeat ?? 0)).toBeLessThanOrEqual(fiveKPace * Math.min(10, 0.08 * 60) + EPS);
    expect(hmSession('H', SMALL)).toEqual({ kind: 'easy' });
  });

  it('MTM and EMT fall back to a plain long run when M is under 6 km (decision 4)', () => {
    // Long-run cap 7 km: 10 min E (2 km) + 5 min T leave < 6 km of M; EMT keeps its E ≥ 10 min, so M ≤ 5 km.
    expect(hmSession('MTM', ctx(50, 40, 7))).toEqual({ kind: 'long', steps: [{ zone: 'E', distanceM: 7000 }] });
    expect(hmSession('EMT', ctx(50, 40, 7))).toEqual({ kind: 'long', steps: [{ zone: 'E', distanceM: 7000 }] });
  });

  // The book rests 60 s each side of the T; the session model has no rest step yet, so none is shown (ledger ruling).
  it('MTM runs M, 5 min T, M (DANIELS Ch.13 wk 19)', () => {
    const s = hmSession('MTM', ctx(50, 80, 20));
    expect(s.kind === 'long' && s.steps.map((st) => st.zone)).toEqual(['E', 'M', 'T', 'M']);
    expect(s.kind === 'long' && s.steps.every((st) => !st.recoveryS && !st.recoveryM)).toBe(true);
  });

  it('TIR: a third of each cap, combo floors T 1.6 / I 1 / R 0.8 km; all below → E + strides', () => {
    const mid = hmSession('TIR', ctx(50, 60, 15)); // T 2, I 1.6, R 1
    expect(mid.kind === 'quality' && mid.steps.map((st) => st.zone)).toEqual(['E', 'T', 'I', 'R', 'E']);
    expect(hmSession('TIR', SMALL)).toEqual({ kind: 'easy' });
    const s = hmSession('TIR', ctx(50, 100, 20)); // T 3.33, I 2.67, R 1.67
    expect(s.kind === 'quality' && s.steps.map((st) => st.zone)).toEqual(['E', 'T', 'I', 'R', 'E']);
    expect(s.kind === 'quality' && s.steps[1]).toEqual({ zone: 'T', distanceM: 3000 }); // Task 2 T shape
  });

  it('time-based T reps stay within their rep length (T5 ≤ 5 min, T10 ≤ 10 min, total ≤ 30 min)', () => {
    const t5 = hmSession('T5', BIG);
    expect(t5.kind === 'quality' && t5.steps[1]?.durationS).toBeLessThanOrEqual(300);
    const t10 = hmSession('T10', ctx(50, 120, 20));
    const main = t10.kind === 'quality' ? t10.steps[1] : undefined;
    expect(main?.durationS).toBeLessThanOrEqual(600);
    expect((main?.durationS ?? 0) * (main?.repeat ?? 0)).toBeLessThanOrEqual(1800);
  });

  it('E90 is at most 90 min at E slow and the long-run cap', () => {
    const s = hmSession('E90', ctx(30, 60, 30));
    expect(s.kind === 'long' && minutesAt(km(s.steps), pacesForVdot(30).E.slow)).toBeLessThanOrEqual(90);
  });

  it('race-week T: 3 × 1600 m with 2 min rest (DANIELS Ch.13 wk 24)', () => {
    const s = hmSession('T1600x3', BIG);
    expect(s.kind === 'quality' && s.steps[1]).toEqual({ zone: 'T', distanceM: 1600, repeat: 3, recoveryS: 120 });
  });
});
