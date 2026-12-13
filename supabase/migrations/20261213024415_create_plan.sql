-- D3f: write a plan and its sessions in one transaction (approved by the owner 2026-12-12).
-- security invoker: RLS still applies, so a user can only write their own plan and sessions.
-- Any failure (two sessions on one date, no disclaimer time) rolls the whole call back.
create function public.create_plan(
  p_input jsonb,
  p_weeks jsonb,
  p_sessions jsonb,
  p_peak_km numeric,
  p_max_long_run_km numeric,
  p_disclaimer_accepted_at timestamptz
) returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_plan bigint;
begin
  if v_user is null then
    raise exception 'create_plan needs a signed-in user' using errcode = '42501';
  end if;

  update public.plans set status = 'archived' where user_id = v_user and status = 'active';

  insert into public.plans (user_id, input, weeks, peak_km, max_long_run_km, disclaimer_accepted_at)
  values (v_user, p_input, p_weeks, p_peak_km, p_max_long_run_km, p_disclaimer_accepted_at)
  returning id into v_plan;

  -- p_sessions: [{ week_index, session_date, kind, steps }]
  insert into public.planned_sessions (user_id, plan_id, week_index, session_date, kind, steps)
  select v_user, v_plan, s.week_index, s.session_date, s.kind, s.steps
  from jsonb_to_recordset(p_sessions) as s (week_index integer, session_date date, kind text, steps jsonb);

  return v_plan;
end;
$$;

revoke execute on function public.create_plan(jsonb, jsonb, jsonb, numeric, numeric, timestamptz) from public, anon;
grant execute on function public.create_plan(jsonb, jsonb, jsonb, numeric, numeric, timestamptz) to authenticated;
