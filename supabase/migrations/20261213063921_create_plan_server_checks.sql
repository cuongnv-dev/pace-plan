-- Final review A and B (approved by the owner 2026-12-13).
-- A: the server stamps the disclaimer time; the client only says it was accepted, so the record cannot be backdated.
-- B: an empty session list is refused before the active plan is archived.
drop function public.create_plan(jsonb, jsonb, jsonb, numeric, numeric, timestamptz);

create function public.create_plan(
  p_input jsonb,
  p_weeks jsonb,
  p_sessions jsonb,
  p_peak_km numeric,
  p_max_long_run_km numeric,
  p_disclaimer_accepted boolean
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
  if p_disclaimer_accepted is not true then
    raise exception 'create_plan needs the disclaimer accepted' using errcode = '22023';
  end if;
  if coalesce(jsonb_array_length(p_sessions), 0) = 0 then
    raise exception 'create_plan needs at least one session' using errcode = '22023';
  end if;

  update public.plans set status = 'archived' where user_id = v_user and status = 'active';

  insert into public.plans (user_id, input, weeks, peak_km, max_long_run_km, disclaimer_accepted_at)
  values (v_user, p_input, p_weeks, p_peak_km, p_max_long_run_km, now())
  returning id into v_plan;

  -- p_sessions: [{ week_index, session_date, kind, steps }]
  insert into public.planned_sessions (user_id, plan_id, week_index, session_date, kind, steps)
  select v_user, v_plan, s.week_index, s.session_date, s.kind, s.steps
  from jsonb_to_recordset(p_sessions) as s (week_index integer, session_date date, kind text, steps jsonb);

  return v_plan;
end;
$$;

revoke execute on function public.create_plan(jsonb, jsonb, jsonb, numeric, numeric, boolean) from public, anon;
grant execute on function public.create_plan(jsonb, jsonb, jsonb, numeric, numeric, boolean) to authenticated;
