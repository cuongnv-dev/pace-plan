import type { RaceResult } from '@paceplan/core';

import { supabase } from '@/auth/supabase';

import { failure, type DataError, type VdotEntry } from './planApi';

type Write = { ok: true } | { ok: false; error: DataError };

/**
 * Stores a result and the VDOT it gives. When only the result was stored, the failure carries its id and the retry
 * passes it back, so no second result is added.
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
  }
  const entry = await supabase.from('vdot_history').insert({ user_id: userId, vdot, result_id: resultId });
  return entry.error ? { ...failure(entry), resultId } : { ok: true };
}

/** Rewrites the result and the VDOT of an entry; `applied_at` stays, so its day does not move. Safe to repeat. */
export async function correctVdot(entry: VdotEntry, next: { result: RaceResult; badConditions: boolean; vdot: number }): Promise<Write> {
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
  const vdot = await supabase.from('vdot_history').update({ vdot: next.vdot }).eq('id', entry.id);
  return vdot.error ? failure(vdot) : { ok: true };
}

/** Deletes the entry, then its result; safe to repeat. */
export async function removeVdot(entry: VdotEntry): Promise<Write> {
  const vdot = await supabase.from('vdot_history').delete().eq('id', entry.id);
  if (vdot.error) return failure(vdot);
  if (!entry.result) return { ok: true };
  const result = await supabase.from('results').delete().eq('id', entry.result.id);
  return result.error ? failure(result) : { ok: true };
}
