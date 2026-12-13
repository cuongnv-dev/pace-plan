-- PacePlan schema, decision D3 (approved by the owner 2026-12-12).
-- Every table: user_id → auth.users on delete cascade, RLS on, one policy "own rows only", no anon access.
-- Training thresholds stay in packages/core/src/rules.ts; checks here only reject impossible values.

-- D3a: every race result entered (Pace screen or the mid-plan test log).
create table public.results (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  distance_m numeric not null check (distance_m > 0),
  duration_s integer not null check (duration_s > 0),
  result_date date not null,
  source text not null check (source in ('pace', 'test_log')),
  bad_conditions boolean not null default false,
  created_at timestamptz not null default now()
);
create index results_user_id_idx on public.results (user_id);

-- D3b: VDOTs the user confirmed (spec 7.5). The current VDOT is the latest applied_at.
create table public.vdot_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  vdot numeric(4, 1) not null check (vdot > 0),
  result_id bigint references public.results (id) on delete set null,
  applied_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index vdot_history_user_id_idx on public.vdot_history (user_id, applied_at desc);
create index vdot_history_result_id_idx on public.vdot_history (result_id);

-- D3c: one row per plan; weeks without their sessions. A plan cannot exist without the disclaimer (spec 7.10).
create table public.plans (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  input jsonb not null,
  weeks jsonb not null,
  peak_km numeric not null check (peak_km >= 0),
  max_long_run_km numeric not null check (max_long_run_km >= 0),
  disclaimer_accepted_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now()
);
create index plans_user_id_idx on public.plans (user_id);
create unique index plans_one_active_idx on public.plans (user_id) where status = 'active';

-- D3d: one row per session; steps are VDOT-independent, so paces are not stored.
create table public.planned_sessions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id bigint not null references public.plans (id) on delete cascade,
  week_index integer not null check (week_index >= 0),
  session_date date not null,
  kind text not null check (kind in ('easy', 'long', 'quality', 'test', 'race')),
  steps jsonb not null,
  created_at timestamptz not null default now(),
  unique (plan_id, session_date)
);
create index planned_sessions_user_id_idx on public.planned_sessions (user_id);

-- D3e: logged runs; session_id null = free run (spec 7.6). One log per session.
create table public.run_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id bigint references public.planned_sessions (id) on delete set null,
  run_date date not null,
  distance_m numeric not null check (distance_m > 0),
  duration_s integer not null check (duration_s > 0),
  feel text not null check (feel in ('easy', 'ok', 'hard')),
  bad_conditions boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index run_logs_user_id_idx on public.run_logs (user_id, run_date);
create unique index run_logs_one_per_session_idx on public.run_logs (session_id) where session_id is not null;

-- RLS: each user reads and writes only their own rows (spec 10). auth.uid() is wrapped in a select so it runs once.
alter table public.results enable row level security;
alter table public.vdot_history enable row level security;
alter table public.plans enable row level security;
alter table public.planned_sessions enable row level security;
alter table public.run_logs enable row level security;

create policy own_rows on public.results for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- result_id, when set, must be one of the user's own results.
create policy own_rows on public.vdot_history for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (result_id is null
      or exists (select 1 from public.results r where r.id = result_id and r.user_id = (select auth.uid())))
  );

create policy own_rows on public.plans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- A session goes only into the user's own plan.
create policy own_rows on public.planned_sessions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.plans p where p.id = plan_id and p.user_id = (select auth.uid()))
  );

-- A log points only at the user's own session.
create policy own_rows on public.run_logs for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (session_id is null
      or exists (select 1 from public.planned_sessions s where s.id = session_id and s.user_id = (select auth.uid())))
  );

-- Signed-out users get nothing (Supabase grants public tables to anon by default).
revoke all on public.results, public.vdot_history, public.plans, public.planned_sessions, public.run_logs from anon;
