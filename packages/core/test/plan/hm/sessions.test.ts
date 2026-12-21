import { describe, expect, it } from 'vitest';
import {
  hmSession, pacesForVdot, QUALITY_LIMITS, raceTimeForVdot, zoneKm, zoneLimitKm,
  type HmCode, type HmCtx, type Session, type Step,
} from '../../../src/index';

const ctx = (vdot: number, weekKm: number, longCapKm: number): HmCtx => ({ vdot, weekKm, longCapKm, paces: pacesForVdot(vdot), printed: false });
const BIG = ctx(50, 60, 15);
const SMALL = ctx(30, 20, 5);
const CODES: HmCode[] = [
  'L', 'L90', 'L22', 'M', 'M60', 'Rset', 'R200', 'R400', 'TR1', 'T3200R', 'T56R', 'RTR', 'H2', 'H3', 'H4', 'H5', 'I1000',
  'T1600', 'T3200', 'T1600R', 'T20R6', 'T20R4', 'MTM', 'TET', 'ET', 'EMT', 'TIR', 'T5', 'T10', 'E90', 'T1600x3',
];
const LONG_CODES: HmCode[] = ['L', 'L90', 'L22', 'MTM', 'EMT', 'E90'];
/** The book's sample runner: VDOT 52, 80 km a week (caps T 8, I 6.4, R 4 km). */
const C52 = ctx(52, 80, 20);
const T52 = pacesForVdot(52).T;
const I52 = pacesForVdot(52).I;
/** Metres jogged in `s` seconds at the slow E pace. */
const jogM = (s: number) => Math.floor((s / pacesForVdot(52).E.slow) * 1000);
const main = (code: HmCode, c: HmCtx = C52) => {
  const s = hmSession(code, c);
  return s.kind === 'quality' ? s.steps.slice(1, -1) : [];
};
const r200 = (repeat: number): Step => ({ zone: 'R', distanceM: 200, repeat, recoveryM: 200 });
const tTime = (s: number, extra: Partial<Step> = {}): Step => ({ zone: 'T', durationS: s, distanceM: Math.floor((s / T52) * 1000), ...extra });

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
    const t = hmSession('T1600', BIG);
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

  it('M and M60 are not cut to the long-run cap (owner 2026-12-14, book)', () => {
    expect(zoneKm(asSession(main('M60', ctx(52, 80, 8))), 'M')).toBe(13.5);
  });

  describe('book cells, VDOT 52 at 80 km (Tables 13.1–13.3)', () => {
    it('R sets: 200 R, 200 jog, 200 R, 400 jog, 400 R, 200 jog; as many sets as the R cap holds (p302)', () => {
      const set: Step[] = [{ zone: 'R', distanceM: 200, repeat: 2, recoveryM: 200 }, { zone: 'E', distanceM: 400 }, { zone: 'R', distanceM: 400 }, { zone: 'E', distanceM: 200 }];
      expect(main('Rset')).toEqual([...set, ...set, ...set, ...set, ...set]);
    });

    it('200 R with 200 jog and 400 R with 400 jog fill the R cap', () => {
      expect(main('R200')).toEqual([r200(20)]);
      expect(main('R400')).toEqual([{ zone: 'R', distanceM: 400, repeat: 10, recoveryM: 400 }]);
    });

    it('weeks 7 and 12: one 1600 m T, then 4 × 200 R', () => {
      expect(main('TR1')).toEqual([{ zone: 'T', distanceM: 1600, repeat: 1, recoveryS: 60, recovery: 'rest' }, r200(4)]);
    });

    it('weeks 8 and 11: 3200 m T reps (2 min) to at least 6 km within the T cap (p303), then 4 × 200 R', () => {
      expect(main('T3200R')).toEqual([{ zone: 'T', distanceM: 3200, repeat: 2, recoveryS: 120, recovery: 'rest' }, r200(4)]);
      expect(main('T3200R', ctx(52, 50, 12.5))[0]?.repeat).toBe(1);
    });

    it('week 9: 5–6 km continuous T within the 20-min limit, then 4 × 200 R', () => {
      expect(main('T56R')).toEqual([{ zone: 'T', distanceM: 4500 }, r200(4)]);
    });

    it('week 10: 4 × 200 R, one 1600 m T, 4 × 200 R', () => {
      expect(main('RTR')).toEqual([r200(4), { zone: 'T', distanceM: 1600, repeat: 1, recoveryS: 60, recovery: 'rest' }, r200(4)]);
    });

    it('H 2/1, 3/2, 4/3, 5/4 min (rep / jog), total ≤ the time of min(10 km, 8%) at 5K race pace (p306)', () => {
      const totalS = (raceTimeForVdot(5000, 52) / 5) * Math.min(10, 0.08 * 80);
      for (const [code, rep, jog] of [['H2', 120, 60], ['H3', 180, 120], ['H4', 240, 180], ['H5', 300, 240]] as const) {
        const [h] = main(code);
        expect(h, code).toMatchObject({ zone: 'I', durationS: rep, recoveryS: jog });
        expect((h?.repeat ?? 0) * rep, code).toBeLessThanOrEqual(totalS);
        expect((h?.repeat ?? 0) * rep, code).toBeGreaterThan(totalS - rep);
      }
    });

    it('1000 m I with 3 min jog, the I cap', () => {
      expect(main('I1000')).toEqual([{ zone: 'I', distanceM: 1000, repeat: 6, recoveryS: 180, recoveryM: jogM(180), recovery: 'jog' }]);
    });

    it('T reps: 1600 m with 1 min, 3200 m with 2 min, the T cap', () => {
      expect(main('T1600')).toEqual([{ zone: 'T', distanceM: 1600, repeat: 5, recoveryS: 60, recovery: 'rest' }]);
      expect(main('T3200')).toEqual([{ zone: 'T', distanceM: 3200, repeat: 2, recoveryS: 120, recovery: 'rest' }]);
    });

    it('week 17: 1600 m T reps to at least 6 km within the T cap (p303), then 4 × 200 R', () => {
      expect(main('T1600R')).toEqual([{ zone: 'T', distanceM: 1600, repeat: 4, recoveryS: 60, recovery: 'rest' }, r200(4)]);
      expect(main('T1600R', ctx(52, 50, 12.5))[0]?.repeat).toBe(3);
    });

    it('weeks 14, 16, 18: 20 min continuous T, then 6 or 4 × 200 R', () => {
      expect(main('T20R6')).toEqual([tTime(1200), r200(6)]);
      expect(main('T20R4')).toEqual([tTime(1200), r200(4)]);
    });

    it('week 21: 3 × 5 min T (1 min), 3 × 3 min I (2 min jog), 3 × 400 R (400 jog)', () => {
      expect(main('TIR')).toEqual([
        tTime(300, { repeat: 3, recoveryS: 60, recovery: 'rest' }),
        { zone: 'I', durationS: 180, distanceM: Math.floor((180 / I52) * 1000), repeat: 3, recoveryS: 120, recoveryM: jogM(120), recovery: 'jog' },
        { zone: 'R', distanceM: 400, repeat: 3, recoveryM: 400 },
      ]);
    });

    it('week 20: 60 min E, then 20, 10, 5 min T with 5 min E between, the last parts dropped to fit the T cap', () => {
      const s = hmSession('ET', C52);
      const steps = s.kind === 'quality' ? s.steps : [];
      expect(steps.filter((st) => st.zone === 'T').map((st) => st.durationS)).toEqual([1200, 600]); // 35 min > 8 km
      expect(steps.map((st) => st.zone)).toEqual(['E', 'T', 'E', 'T', 'E']);
      expect(steps[0]).toEqual({ zone: 'E', distanceM: Math.floor(((60 * 60) / pacesForVdot(52).E.slow) * 2) * 500 });
    });

    it('week 22: T reps of exactly 5 min with 1 min rest, as many as fit the T cap, else E below the floor (Table 13.3)', () => {
      for (let vdot = 30; vdot <= 85; vdot++) for (const weekKm of [20, 32, 48, 65, 80, 129]) {
        const label = `VDOT ${vdot}, ${weekKm} km`;
        const capKm = zoneLimitKm('T', weekKm, pacesForVdot(vdot).T);
        const s = hmSession('T5', ctx(vdot, weekKm, 15));
        expect(s.kind, label).toBe(capKm < QUALITY_LIMITS.floorKm.T ? 'easy' : 'quality');
        if (s.kind === 'easy') continue;
        const [t, ...more] = s.steps.slice(1, -1);
        expect(more, label).toEqual([]);
        expect(t, label).toMatchObject({ zone: 'T', durationS: 300, recoveryS: 60, recovery: 'rest' });
        const repKm = (t?.distanceM ?? 0) / 1000;
        expect(repKm * (t?.repeat ?? 0), label).toBeLessThanOrEqual(capKm + EPS);
        expect(repKm * ((t?.repeat ?? 0) + 1), label).toBeGreaterThan(capKm);
      }
    });
    it('week 23: 2 × 10 min T (2 min) + 2 × 5 min T (1 min); 5-min reps dropped first to fit the T cap', () => {
      expect(main('T10')).toEqual([tTime(600, { repeat: 2, recoveryS: 120, recovery: 'rest' }), tTime(300, { repeat: 2, recoveryS: 60, recovery: 'rest' })]);
      expect(main('T10', ctx(52, 60, 15))).toEqual([tTime(600, { repeat: 2, recoveryS: 120, recovery: 'rest' })]);
    });

    it('week 10: long run < 90 min at E slow', () => {
      const s = hmSession('L90', C52);
      expect(s.kind === 'long' && minutesAt(km(s.steps), pacesForVdot(52).E.slow)).toBeLessThanOrEqual(90);
    });

    it('printed amounts shrink to the zone caps: VDOT 30 at 20 km (T 2, R 1 km)', () => {
      expect(main('T20R6', SMALL)).toEqual([{ zone: 'T', distanceM: 2000 }, r200(5)]);
    });

    it('a T-only cell under the 3 km T floor is an E + strides day', () => {
      expect(hmSession('T1600', SMALL)).toEqual({ kind: 'easy' }); // T cap 2 km
    });

    it('a T + R cell without room for its T part is an E + strides day', () => {
      expect(hmSession('TR1', ctx(52, 15, 5))).toEqual({ kind: 'easy' }); // T cap 1.5 < 1.6
    });

    it('TET and ET are not cut to the long-run cap (owner 2026-12-14, book)', () => {
      const tet = hmSession('TET', ctx(52, 80, 8));
      expect(tet.kind === 'quality' && tet.steps.filter((st) => st.zone === 'E').length).toBe(3);
      expect(hmSession('ET', ctx(52, 80, 8)).kind).toBe('quality');
    });
  });

  describe('printed amounts uncut, VDOT 52 at 50 km (Tables 13.1–13.3)', () => {
    const P52 = { ...ctx(52, 50, 12.5), printed: true };
    const e = (km: number): Step => ({ zone: 'E', distanceM: km * 1000 });
    const m = (km: number): Step => ({ zone: 'M', distanceM: km * 1000 });
    const rest = (repeat: number, recoveryS: number): Partial<Step> => ({ repeat, recoveryS, recovery: 'rest' });
    const t10 = tTime(600, rest(2, 60));
    it.each<[HmCode, Step[]]>([
      ['T56R', [{ zone: 'T', distanceM: 5000 }, r200(4)]],
      ['T20R6', [tTime(1200), r200(6)]],
      ['T20R4', [tTime(1200), r200(4)]],
      ['TIR', [
        tTime(300, rest(3, 60)),
        { zone: 'I', durationS: 180, distanceM: Math.floor((180 / I52) * 1000), repeat: 3, recoveryS: 120, recoveryM: jogM(120), recovery: 'jog' },
        { zone: 'R', distanceM: 400, repeat: 3, recoveryM: 400 },
      ]],
      ['TET', [t10, e(11), t10]],
      ['T10', [tTime(600, rest(2, 120)), tTime(300, rest(2, 60))]],
      ['M60', [m(13.5)]],
      ['T1600x3', [{ zone: 'T', distanceM: 1600, ...rest(3, 120) }]],
    ])('%s', (code, steps) => expect(main(code, P52)).toEqual(steps));

    it('ET: 60 min E, then 20, 10 and 5 min T with 5 min E between', () => {
      expect(hmSession('ET', P52)).toEqual({ kind: 'quality', steps: [e(11), tTime(1200), e(1), tTime(600), e(1), tTime(300), e(2)] });
    });
    it('long-run-day cells: E90, MTM, EMT', () => {
      expect(hmSession('E90', P52)).toEqual({ kind: 'long', steps: [e(16.5)] });
      expect(hmSession('MTM', P52)).toEqual({ kind: 'long', steps: [e(2), m(6.5), tTime(300), m(6.5)] });
      expect(hmSession('EMT', P52)).toEqual({ kind: 'long', steps: [e(8), m(6.5), tTime(1200)] });
    });
    it('a slow runner keeps the printed minutes (EMT at VDOT 30: M under 6 km)', () => {
      const s = hmSession('EMT', { ...ctx(30, 50, 12.5), printed: true });
      expect(s.kind === 'long' && s.steps.map((st) => st.zone)).toEqual(['E', 'M', 'T']);
    });
    it('open cells keep their limits', () => {
      for (const code of ['L', 'M', 'Rset', 'R200', 'R400', 'H4', 'I1000', 'T1600', 'T3200R', 'T5'] as const) expect(hmSession(code, P52), code).toEqual(hmSession(code, { ...P52, printed: false }));
    });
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

  it('E90 is at most 90 min at E slow and the long-run cap', () => {
    const s = hmSession('E90', ctx(30, 60, 30));
    expect(s.kind === 'long' && minutesAt(km(s.steps), pacesForVdot(30).E.slow)).toBeLessThanOrEqual(90);
  });

  it('race-week T: 3 × 1600 m with 2 min rest (DANIELS Ch.13 wk 24)', () => {
    const s = hmSession('T1600x3', C52);
    expect(s.kind === 'quality' && s.steps[1]).toEqual({ zone: 'T', distanceM: 1600, repeat: 3, recoveryS: 120, recovery: 'rest' });
  });
});
