import { PHASE_PRIORITY, TAPER, VOLUME } from '../rules';
import type { Goal, Phase } from './types';

export type PhaseLengths = { I: number; II: number; III: number; IV: number; taper: number };

/** A single Phase II week merges into Phase III (spec 7.3). */
const mergeSingleII = (p: PhaseLengths): PhaseLengths => (p.II === 1 ? { ...p, II: 0, III: p.III + 1 } : p);

/**
 * Weeks per phase for an N-week plan (spec 7.3): count priority numbers 1..N per phase, merge a single
 * Phase II week into III; on a low base move weeks from II, then III (keeping III ≥ 2), into I.
 * `taper` is cut from the end of Phase IV.
 */
export const phaseLengths = (n: number, goal: Goal, lowBase: boolean): PhaseLengths => {
  const count = (nums: readonly number[]) => nums.filter((k) => k <= n).length;
  let p = mergeSingleII({
    I: count(PHASE_PRIORITY.I),
    II: count(PHASE_PRIORITY.II),
    III: count(PHASE_PRIORITY.III),
    IV: count(PHASE_PRIORITY.IV),
    taper: TAPER.weeks[goal].find(([minN]) => n >= minN)?.[1] ?? 1,
  });
  if (lowBase) {
    const need = VOLUME.lowBaseMinPhaseI[goal];
    while (p.I < need && p.II > 0) p = { ...p, I: p.I + 1, II: p.II - 1 };
    while (p.I < need && p.III > VOLUME.minPhaseIII) p = { ...p, I: p.I + 1, III: p.III - 1 };
    p = mergeSingleII(p);
  }
  return p;
};

/** Phase of week `index` (0 = week 0, then 1..N). */
export const phaseOfWeek = (p: PhaseLengths, index: number): Phase => {
  if (index === 0) return 'pre';
  if (index <= p.I) return 'I';
  if (index <= p.I + p.II) return 'II';
  if (index <= p.I + p.II + p.III) return 'III';
  return 'IV';
};
