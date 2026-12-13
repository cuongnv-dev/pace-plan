import type { RaceResult } from '@paceplan/core';

// The Pace result carried into create-plan across sign-in (D4c). Route params are lost when the guard swaps the stack.
// shortcut: lives in memory only, lost if the app is killed mid-flow; persist it if runners complain.
let pending: RaceResult | null = null;

export const setPendingResult = (r: RaceResult | null) => {
  pending = r;
};
export const getPendingResult = (): RaceResult | null => pending;
