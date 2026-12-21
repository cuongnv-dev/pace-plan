import type { EnteredResult } from './vdotApi';

// New results whose save failed: they may be stored without the app showing them, so the next save removes them first (A67).
// Kept outside the form, which can be closed and opened again, until a save or a load works or the runner signs out.
let tried: { userId: string; results: EnteredResult[] } | null = null;

export const getTried = (userId: string): EnteredResult[] | undefined => (tried?.userId === userId ? tried.results : undefined);
export const addTried = (userId: string, entered: EnteredResult) => {
  tried = { userId, results: [...(getTried(userId) ?? []), entered] };
};
/** A load that worked shows what these stored: `seen` is `getTried` from before it began. */
export const forgetTried = (userId: string, seen: EnteredResult[] = []) => {
  const left = getTried(userId)?.filter((x) => !seen.includes(x));
  if (left) tried = left.length ? { userId, results: left } : null;
};
export const clearTried = () => {
  tried = null;
};
