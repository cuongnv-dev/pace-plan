import { FM_SUGGEST } from '../../rules';
import { generatePlan } from '../generate';
import { completeLongestRun, validatePlanInput, type PlanInputDraft } from '../input';
import { planVolume, type PlanVolume } from '../mondayWeeks';
import type { ConsistentWeeks, FmPlanId, Plan, PlanInput } from '../types';
import { validatePlan } from '../validate';
import { fmCalendar } from './calendar';
import { hasTwoRunWeek } from './warnings';

export type SuggestReason =
  | 'newRunner' | 'lowVolume' | 'highVolume' | 'longRunTwoHours' | 'longWindow' | 'shortWindow'
  | 'consistent' | 'fiveRuns' | 'steady' | 'fallback';
export type PickedBy = 'noFast' | 'lowKm' | 'final18' | 'longWindow' | 'shortWindow' | 'steady' | 'fallback';
export type FmSuggestion = {
  default: FmPlanId;
  /** The rule that chose `default`, in the order they are checked (owner 2026-12-15, D5h). */
  pickedBy: PickedBy;
  /** Basic first, then book order: 2Q, cycle4, cycle5, final18, final18Time, final12. `volume`: the size of the plan it would give; `twoRunWeek`: that plan has the warning (spec 7.4). */
  offered: { id: FmPlanId; reasons: SuggestReason[]; volume: PlanVolume; twoRunWeek?: true }[];
  hidden: { id: FmPlanId; why: 'conditions' | 'cannotFit' }[];
};

const ORDER: readonly FmPlanId[] = ['basic', '2Q', 'cycle4', 'cycle5', 'final18', 'final18Time', 'final12'];
const RANK: Record<ConsistentWeeks, number> = { '<4': 0, '4-5': 1, '6+': 2 };
const inRange = (n: number, [lo, hi]: readonly [number, number]) => n >= lo && n <= hi;

const fits = (plan: Plan, input: PlanInput): boolean => {
  // Small weeks can lose every run to the minimum lengths: a full week without a run is not a plan.
  return validatePlan(plan, input).length === 0 && plan.weeks.every((w) => w.days < 7 || w.sessions.length > 0);
};

/**
 * Which FM programs are offered, hidden and suggested for this runner (spec 7.3, Plan 2e-e). Missing profile fields
 * count as the least fit answer; the longest run may be given in km or minutes (draft). A program whose plan breaks a rule is hidden. Throws for HM and for an input `validatePlanInput` rejects.
 */
export const suggestFmPlan = (input: PlanInputDraft): FmSuggestion => {
  if (input.goal !== 'FM') throw new Error('suggestFmPlan is for FM plans only');
  // A completed input keeps its minutes: recomputing them from the floored km would turn an entered 120 min into 118.
  const { longestRunKm, longestRunMin } = input;
  const full = longestRunKm !== undefined && longestRunMin !== undefined ? { ...input, longestRunKm } : completeLongestRun(input);
  // An input plan creation rejects is an error, not a plan that cannot fit (a generator error stays an error too).
  const errors = validatePlanInput(full);
  if (errors.length) throw new RangeError(`Invalid FM plan input: ${errors.join(', ')}`);
  const R = FM_SUGGEST;
  const weeks = fmCalendar(full.today, full.raceDate).weeks.length;
  const runs = full.runsPerWeek >= R.minRuns;
  const consistency = RANK[full.consistentWeeks ?? '<4'];
  const consistent2Q = consistency >= RANK[R.consistent2Q];
  const consistentOther = consistency >= RANK[R.consistentOther];
  const final18 = full.currentKmPerWeek >= R.final18.km && (full.longestRunMin ?? 0) >= R.final18.longMin;
  const noFast = !full.fastWorkouts6w;
  const lowKm = full.currentKmPerWeek < R.basicBelowKm;
  const longWindow = inRange(weeks, R.cycle4Weeks);
  const steady = full.consistentWeeks === R.consistentOther && full.currentKmPerWeek >= R.steadyFromKm;

  // Reasons per program when its conditions hold, null when they do not (Basic: always).
  const basicReasons: SuggestReason[] = noFast || lowKm ? [...(noFast ? ['newRunner' as const] : []), ...(lowKm ? ['lowVolume' as const] : [])] : ['fallback'];
  const final18Reasons: SuggestReason[] | null = final18 ? ['highVolume', 'longRunTwoHours'] : null;
  const rows: Record<FmPlanId, SuggestReason[] | null> = {
    basic: basicReasons,
    '2Q': runs && consistent2Q ? ['fiveRuns', 'consistent', ...(inRange(weeks, R.twoQWeeks) ? ['shortWindow' as const] : [])] : null,
    cycle4: runs && consistentOther ? ['fiveRuns', ...(longWindow ? ['longWindow' as const] : steady ? ['steady' as const] : [])] : null,
    cycle5: runs ? ['fiveRuns'] : null,
    final18: final18Reasons,
    final18Time: runs ? final18Reasons : null,
    final12: runs && consistentOther && inRange(weeks, R.final12Weeks) ? ['shortWindow', 'consistent'] : null,
  };

  const offered: FmSuggestion['offered'] = [];
  const hidden: FmSuggestion['hidden'] = [];
  for (const id of ORDER) {
    const reasons = rows[id];
    // Basic is always offered (spec 7.3): it is the fallback default.
    if (!reasons) {
      hidden.push({ id, why: 'conditions' });
      continue;
    }
    const i = { ...full, fmPlan: id };
    const plan = generatePlan(i);
    if (id !== 'basic' && !fits(plan, i)) hidden.push({ id, why: 'cannotFit' });
    else offered.push({ id, reasons, volume: planVolume(plan), ...(hasTwoRunWeek(plan) ? { twoRunWeek: true as const } : {}) });
  }

  const has = (id: FmPlanId) => offered.some((o) => o.id === id);
  const [pick, pickedBy]: [FmPlanId, PickedBy] =
    noFast ? ['basic', 'noFast']
      : lowKm ? ['basic', 'lowKm']
        : has('final18') ? ['final18', 'final18']
          : longWindow && has('cycle4') ? ['cycle4', 'longWindow']
            : inRange(weeks, R.twoQWeeks) && consistent2Q && has('2Q') ? ['2Q', 'shortWindow']
              : steady && has('cycle4') ? ['cycle4', 'steady']
                : ['basic', 'fallback'];
  return { default: pick, pickedBy, offered, hidden };
};
