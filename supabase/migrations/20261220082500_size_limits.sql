-- Security audit 2026-12-20 (approved by the owner): a signed-in user could store data of any size.
-- The biggest plan the app makes has 158 sessions and 39 kB as text, so these limits never reach a real runner.
alter table public.run_logs add constraint run_logs_notes_length check (char_length(notes) <= 2000);

-- Same as before, plus the size check. `security definer` must be repeated: `create or replace` resets it.
create or replace function public.create_plan(
  p_input jsonb,
  p_weeks jsonb,
  p_sessions jsonb,
  p_peak_km numeric,
  p_max_long_run_km numeric,
  p_disclaimer_accepted boolean
) returns bigint
language plpgsql
security definer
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
  if jsonb_array_length(p_sessions) > 400
    or octet_length(p_input::text) + octet_length(p_weeks::text) + octet_length(p_sessions::text) > 200000 then
    raise exception 'create_plan got a plan that is too large' using errcode = '22023';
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
