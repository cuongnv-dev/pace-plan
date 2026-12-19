import type { RaceResult } from '@paceplan/core';

import { supabase } from '@/auth/supabase';

import { failure, type Write } from './failure';
import type { VdotEntry } from './planApi';

/** Stores a result and the VDOT it gives. Safe to repeat: what an earlier try stored is found again by its values. */
export async function saveVdot(args: { userId: string; result: RaceResult; badConditions: boolean; vdot: number }): Promise<Write> {
  const { userId, result, badConditions, vdot } = args;
  const row = { distance_m: result.distanceM, duration_s: result.durationS, result_date: result.date, source: 'pace', bad_conditions: badConditions };
  // A failed try may have stored the result, or its entry too, and lost only the answer. The same result never counts twice
  // (core: "old"), so an entry found here is that try's.
  const stored = await supabase.from('results').select('id, vdot_history(id)').match(row).order('id', { ascending: false }).limit(1).maybeSingle();
  if (stored.error) return failure(stored);
  if (stored.data?.vdot_history.length) return { ok: true };
  let resultId = stored.data?.id;
  if (resultId === undefined) {
    const inserted = await supabase.from('results').insert({ user_id: userId, ...row }).select('id').single();
    if (inserted.error) return failure(inserted);
    resultId = inserted.data.id;
  }
  const entry = await supabase.from('vdot_history').insert({ user_id: userId, vdot, result_id: resultId });
  return entry.error ? failure(entry) : { ok: true };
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
