-- Full app test 2026-12-21, findings A50, A70, A72, A73, A78 (approved by the owner 2026-12-21). No RLS policy changes.
-- With a row that breaks a check, or two equal results, this fails and changes nothing (docs/release.md has the queries).

-- A72: NaN and Infinity are greater than 0 in Postgres, so "> 0" lets them through. NaN also sorts above Infinity.
-- A day without end is a valid date to Postgres and none to the app.
alter table public.results
  add constraint results_distance_m_finite check (distance_m < 'Infinity'),
  add constraint results_result_date_finite check (isfinite(result_date));
alter table public.plans
  add constraint plans_km_finite check (peak_km < 'Infinity' and max_long_run_km < 'Infinity');
alter table public.planned_sessions
  add constraint planned_sessions_session_date_finite check (isfinite(session_date));
alter table public.profiles
  add constraint profiles_weight_kg_finite check (weight_kg < 1000);
alter table public.vdot_history
  add constraint vdot_history_vdot_finite check (vdot < 1000),
  -- A50: the runner's calendar day the VDOT applies from. null: an older app wrote the row, `applied_at` gives the day.
  add column applied_on date check (isfinite(applied_on));
alter table public.run_logs
  add constraint run_logs_distance_m_finite check (distance_m < 'Infinity'),
  add constraint run_logs_run_date_finite check (isfinite(run_date)),
  add constraint run_logs_started_at_finite check (isfinite(started_at)),
  -- A78: the end with its pauses, which started_at + duration_s leaves out. null: not known.
  add column ended_at timestamptz check (isfinite(ended_at));

-- A70: one result, and one VDOT of it, however many phones or retries save it.
create unique index results_same_result_idx
  on public.results (user_id, distance_m, duration_s, result_date, source, bad_conditions);
-- An index, not a unique constraint: with a constraint PostgREST sees a one-to-one relation and embeds
-- results(vdot_history) as an object, and the app on phones reads a list.
drop index public.vdot_history_result_id_idx;
create unique index vdot_history_result_id_idx on public.vdot_history (result_id);

-- A73: same as before, plus the shapes the app reads. `security definer` must be repeated: `create or replace` resets it.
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
  if jsonb_typeof(p_input) is distinct from 'object' then
    raise exception 'create_plan needs an input object' using errcode = '22023';
  end if;
  -- coalesce: a missing list counts as an empty one. A value that is no list raises 22023 by itself.
  if coalesce(jsonb_array_length(p_weeks), 0) = 0
    or exists (select 1 from jsonb_array_elements(p_weeks) as w (week) where jsonb_typeof(w.week) <> 'object') then
    raise exception 'create_plan needs a list of weeks' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_sessions) as s (session)
    where jsonb_typeof(s.session -> 'steps') is distinct from 'array' or s.session -> 'steps' = '[]'
  ) then
    raise exception 'create_plan needs steps in every session' using errcode = '22023';
  end if;
  -- abs: -Infinity too. `is not true` also refuses a missing value.
  if (abs(p_peak_km) < 'Infinity' and abs(p_max_long_run_km) < 'Infinity') is not true then
    raise exception 'create_plan needs finite km' using errcode = '22023';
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
