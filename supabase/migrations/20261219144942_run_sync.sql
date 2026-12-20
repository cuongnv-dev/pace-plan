-- Runs synced from Apple Health (spec 7.6, Plan 5 D3). No app version wrote to run_logs before, so the new required
-- columns need no backfill: on a table with rows this migration fails instead of inventing values.
alter table public.run_logs
  alter column feel drop not null,
  add column health_uuid uuid not null,
  add column started_at timestamptz not null,
  add column avg_hr smallint check (avg_hr between 30 and 250),
  -- true: the runner said this run is no planned session. session_id null and free_run false: not answered yet.
  add column free_run boolean not null default false,
  add constraint run_logs_free_run_unmatched check (not free_run or session_id is null),
  add constraint run_logs_health_uuid_key unique (user_id, health_uuid);
