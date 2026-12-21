import type { RaceResult } from '@paceplan/core';

import { getPlanDraft, patchPlanDraft } from './planDraft';

// The Pace result carried into create-plan across sign-in (D4c). Route params are lost when the guard swaps the stack.
export const setPendingResult = (r: RaceResult | null) => patchPlanDraft({ pending: r ?? undefined });
export const getPendingResult = (): RaceResult | null => getPlanDraft().pending ?? null;
