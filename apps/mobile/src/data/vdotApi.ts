import type { RaceResult } from '@paceplan/core';

import { supabase } from '@/auth/supabase';
import { toIsoDate } from '@/i18n/isoDate';

import { failure, type Write } from './failure';
import type { VdotEntry } from './planApi';

/** Postgres unique_violation: another request stored the row first (a second phone, or a try whose answer was lost). */
const REPEATED = '23505';

const toValues = (result: RaceResult, badConditions: boolean) => ({
  distance_m: result.distanceM,
  duration_s: result.durationS,
  result_date: result.date,
  bad_conditions: badConditions,
});
const sameValues = (a: ReturnType<typeof toValues>, b: ReturnType<typeof toValues>) =>
  (Object.keys(a) as (keyof typeof a)[]).every((key) => a[key] === b[key]);
/** The stored result with these values and the entry that counts it. The database keeps one of each (unique indexes). */
const findResult = (values: ReturnType<typeof toValues>) =>
  supabase.from('results').select('id, vdot_history(id)').match({ ...values, source: 'pace' }).maybeSingle();

export type EnteredResult = { result: RaceResult; badConditions: boolean };

/**
 * Stores a result and the VDOT it gives. Safe to repeat, also at the same time: what another try stored is found again by its values.
 * `tried`: the results of earlier tries that failed. The runner has corrected them since, so what those stored goes first.
 * shortcut: a tried result is found by its values, so the same one stored by another phone in between goes too; a key per try in the database would tell them apart.
 */
export async function saveVdot(args: EnteredResult & { userId: string; vdot: number; tried?: EnteredResult[] }): Promise<Write> {
  const { userId, badConditions, vdot, tried = [] } = args;
  const values = toValues(args.result, badConditions);
  for (const old of tried) {
    const oldValues = toValues(old.result, old.badConditions);
    if (sameValues(oldValues, values)) continue;
    const left = await findResult(oldValues);
    if (left.error) return failure(left);
    if (!left.data) continue;
    const [counted] = left.data.vdot_history;
    if (counted) {
      const removed = await supabase.from('vdot_history').delete().eq('id', counted.id);
      if (removed.error) return failure(removed);
    }
    await dropResult(left.data.id);
  }
  // A failed try may have stored the result, or its entry too, and lost only the answer. The same result never counts twice
  // (core: "old"), so an entry found here is that try's.
  let stored = await findResult(values);
  if (stored.error) return failure(stored);
  let resultId = stored.data?.id;
  if (resultId === undefined) {
    const inserted = await supabase.from('results').insert({ user_id: userId, ...values, source: 'pace' }).select('id').single();
    if (inserted.error?.code === REPEATED) {
      stored = await findResult(values);
      if (!stored.data) return failure(stored);
      resultId = stored.data.id;
    } else if (inserted.error) return failure(inserted);
    else resultId = inserted.data.id;
  }
  if (stored.data?.vdot_history.length) return { ok: true };
  const entry = await supabase.from('vdot_history').insert({ user_id: userId, vdot, result_id: resultId, applied_on: toIsoDate(new Date()) });
  return entry.error && entry.error.code !== REPEATED ? failure(entry) : { ok: true };
}

/**
 * Rewrites the VDOT of an entry, then its result; `applied_on` and `applied_at` stay, so its day does not move. Safe to repeat.
 * The VDOT goes first: if the second write fails, the paces are already right.
 */
export async function correctVdot(entry: VdotEntry, next: { result: RaceResult; badConditions: boolean; vdot: number }): Promise<Write> {
  const vdot = await supabase.from('vdot_history').update({ vdot: next.vdot }).eq('id', entry.id).select('id');
  // No row is no error for PostgREST: the entry is already gone.
  if (vdot.error || vdot.data.length === 0) return failure(vdot);
  if (!entry.result) return { ok: true };
  const values = toValues(next.result, next.badConditions);
  const partly = (res: Parameters<typeof failure>[0]) => ({ ...failure(res), partSaved: true as const });
  const result = await supabase.from('results').update(values).eq('id', entry.result.id).select('id');
  if (result.error && result.error.code !== REPEATED) return partly(result);
  if (result.data?.length) return { ok: true };

  // These values are stored in another row, or another phone has moved the entry and its old result is gone.
  const stored = await findResult(values);
  if (!stored.data) return partly(stored);
  const holder = stored.data.vdot_history[0]?.id;
  if (holder !== undefined && holder !== entry.id) {
    // The result counts already, in the other entry: that one stays, with the VDOT the runner just confirmed.
    const kept = await supabase.from('vdot_history').update({ vdot: next.vdot }).eq('id', holder);
    if (kept.error) return partly(kept);
    const removed = await removeVdot(entry);
    return removed.ok ? removed : { ...removed, partSaved: true };
  }
  if (holder === undefined) {
    const moved = await supabase.from('vdot_history').update({ result_id: stored.data.id }).eq('id', entry.id);
    if (moved.error) return partly(moved);
  }
  await dropResult(entry.result.id);
  return { ok: true };
}

/** Deletes the entry, then its result; safe to repeat. */
export async function removeVdot(entry: VdotEntry): Promise<Write> {
  const vdot = await supabase.from('vdot_history').delete().eq('id', entry.id);
  if (vdot.error) return failure(vdot);
  if (entry.result) await dropResult(entry.result.id);
  return { ok: true };
}

/**
 * Deletes a result that no entry points to. Its failure is none of the caller: a row left behind is used by nothing.
 * shortcut: an entry stored between the two requests loses its result (not its VDOT); a database function would close that gap.
 */
async function dropResult(id: number) {
  const used = await supabase.from('vdot_history').select('id').eq('result_id', id).limit(1);
  if (used.data?.length === 0) await supabase.from('results').delete().eq('id', id);
}
