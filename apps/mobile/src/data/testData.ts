import type { PlanData } from './planApi';

/** A PlanData for tests: empty (a new user) unless the patch says otherwise. */
export const planData = (patch: Partial<PlanData> = {}): PlanData => ({ vdot: null, vdotHistory: [], runs: [], active: null, profile: null, ...patch });
