import type { RaceResult } from '@paceplan/core';

import { supabase } from '@/auth/supabase';

import { failure, type DataError, type VdotEntry } from './planApi';

type Write = { ok: true } | { ok: false; error: DataError };

/**
 * Stores a result and the VDOT it gives. When only the result was stored, the failure carries its id and the retry
 * passes it back, so no second result or entry is added.
 */
export async function saveVdot(args: {
  userId: string;
  result: RaceResult;
  badConditions: boolean;
  vdot: number;
  resultId?: number;
}): Promise<{ ok: true } | { ok: false; error: DataError; resultId?: number }> {
  const { userId, result, badConditions, vdot } = args;
  let { resultId } = args;
  if (resultId === undefined) {
    const inserted = await supabase
      .from('results')
      .insert({
        user_id: userId,
        distance_m: result.distanceM,
        duration_s: result.durationS,
        result_date: result.date,
        source: 'pace',
        ...(badConditions && { bad_conditions: true }), // the column defaults to false
      })
      .select('id')
      .single();
    if (inserted.error) return failure(inserted);
    resultId = inserted.data.id;
  } else {
    // The first try may have stored the entry and lost only the answer; with a second entry a correction would find the wrong one before it.
    const stored = await supabase.from('vdot_history').select('id').eq('result_id', resultId).limit(1);
    if (stored.error) return { ...failure(stored), resultId };
    if (stored.data.length > 0) return { ok: true };
  }
  const entry = await supabase.from('vdot_history').insert({ user_id: userId, vdot, result_id: resultId });
  return entry.error ? { ...failure(entry), resultId } : { ok: true };
}

/**
 * Rewrites the VDOT of an entry, then its result; `applied_at` stays, so its day does not move. Safe to repeat.
 * The VDOT goes first: if the second write fails, the paces are already right.
 */
export async function correctVdot(entry: VdotEntry, next: { result: RaceResult; badConditions: boolean; vdot: number }): Promise<Write> {
  const vdot = await supabase.from('vdot_history').update({ vdot: next.vdot }).eq('id', entry.id).select('id');
  // No row is no error for PostgREST: the entry is already gone.
  if (vdot.error || vdot.data.length === 0) return failure(vdot);
  if (entry.result) {
    const result = await supabase
      .from('results')
      .update({
        distance_m: next.result.distanceM,
        duration_s: next.result.durationS,
        result_date: next.result.date,
        bad_conditions: next.badConditions,
      })
      .eq('id', entry.result.id);
    if (result.error) return failure(result);
  }
  return { ok: true };
}

/** Deletes the entry, then its result; safe to repeat. */
export async function removeVdot(entry: VdotEntry): Promise<Write> {
  const vdot = await supabase.from('vdot_history').delete().eq('id', entry.id);
  if (vdot.error) return failure(vdot);
  // The removal is done: if this delete fails, the result row left behind is used by nothing.
  if (entry.result) await supabase.from('results').delete().eq('id', entry.result.id);
  return { ok: true };
}
