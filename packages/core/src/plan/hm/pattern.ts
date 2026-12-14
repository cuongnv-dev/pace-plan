import { HM_FIT } from '../../rules';

export type HmPhaseLengths = { I: number; II: number; III: number; IV: number };
const ORDER = ['I', 'II', 'III', 'IV'] as const;

/** Weeks per HM phase for an `n`-week plan (spec 7.3, HM_FIT); sums to `n`. */
export const hmPhaseLengths = (n: number): HmPhaseLengths => {
  const six = HM_FIT.phaseWeeks;
  if (n >= 3 * six) return { I: n - 3 * six, II: six, III: six, IV: six };
  const p = { I: 0, II: six, III: six, IV: six };
  for (let cut = 3 * six - n, i = 0; cut > 0; cut--, i = (i + 1) % 3) p[ORDER[i + 1] as 'II' | 'III' | 'IV']--;
  return p;
};

/** Native week (1–24) of plan week `index` (1..n): each phase keeps its last native weeks; extra base weeks are week 1. */
export const hmNativeWeek = (n: number, index: number): number => {
  const lengths = hmPhaseLengths(n);
  let before = 0;
  for (const [i, phase] of ORDER.entries()) {
    const len = lengths[phase];
    if (index <= before + len) {
      const end = (i + 1) * HM_FIT.phaseWeeks;
      return Math.max(i * HM_FIT.phaseWeeks + 1, end - (before + len - index));
    }
    before += len;
  }
  throw new RangeError(`week ${index} is outside a ${n}-week plan`);
};
