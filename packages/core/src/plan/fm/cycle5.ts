import { FM_CYCLE5, HM_SESSIONS, QUALITY_LIMITS } from '../../rules';
import { floorTo, KM_EPS, zoneLimitKm } from '../limits';
import { qualitySession, wrapQ } from '../templates';
import type { Plan, PlanInput, Step } from '../types';
import { generateFm, type FmSlotCell } from './generate';
import type { FmCtx, FmSession } from './sessions';
import { bandOf, type BookWeek } from './tables';

type Fast = (typeof FM_CYCLE5.fast)[number] | 'T';

const LONG: FmSlotCell['cell'] = { pieces: [{ z: 'L' }] };

/** M run at the week's M limit, 0.5 km steps, between the 10-min E warm-up and cool-down. */
const mRun = ({ weekKm, paces }: FmCtx): FmSession => {
  const km = floorTo(zoneLimitKm('M', weekKm, paces.M), FM_CYCLE5.mRoundKm);
  return km > 0 ? { kind: 'quality', steps: wrapQ([{ zone: 'M', distanceM: km * 1000 }], paces) } : { kind: 'easy' };
};

/** T, R, I or I + R at the week's limits (I + R: half each, combo floors); under the floor the day is E + strides. */
const fast = (code: Fast) => ({ weekKm, paces }: FmCtx): FmSession => {
  const zones = code === 'IR' ? (['I', 'R'] as const) : ([code] as const);
  const floors = zones.length > 1 ? HM_SESSIONS.combo.floorKm : QUALITY_LIMITS.floorKm;
  const main = zones.flatMap((z): Step[] => {
    const km = zoneLimitKm(z, weekKm, paces[z]) / zones.length;
    // qualitySession wraps its main set; the main steps alone go into one combined session.
    return km < floors[z] - KM_EPS ? [] : qualitySession(z, km, paces).slice(1, -1).filter((s) => (s.repeat ?? 1) > 0);
  });
  return main.length ? { kind: 'quality', steps: wrapQ(main, paces) } : { kind: 'easy' };
};

/**
 * Daniels' 5-week cycle (Table 14.5; plan 2e-c): cycles counted back from the end of the plan so book week 4 is cycle week 5
 * (a cut first cycle loses its start), week km = staircase, VDOT now; the last 3 weeks are 2Q's weeks 3–1, no strides.
 */
export const generateCycle5 = (input: PlanInput): Plan =>
  generateFm(input, {
    id: 'cycle5',
    nativeWeeks: Number.POSITIVE_INFINITY, // repeatable: no base weeks
    vdotOffset: [[1, 0]],
    week: (w, peak) => {
      if (w <= FM_CYCLE5.tailWeeks) {
        const c = bandOf(peak).weeks[w as BookWeek];
        return { p: c.p, sessions: [{ cell: c.q1, slot: 'long' }, { cell: c.q2, slot: 'day4' }], noStrides: true };
      }
      const i = 4 - ((w - FM_CYCLE5.tailWeeks - 1) % 5); // 0-based cycle week
      const longDay = FM_CYCLE5.longDay[i] === 'L' ? LONG : mRun;
      return { p: 1, sessions: [{ cell: longDay, slot: 'long' }, { cell: fast('T'), slot: 'day4' }, { cell: fast(FM_CYCLE5.fast[i] ?? 'R'), slot: 'day5' }], strides: FM_CYCLE5.strides[i] };
    },
    race: (peak) => bandOf(peak).race,
  });
