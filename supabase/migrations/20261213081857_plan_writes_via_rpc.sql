-- Audit #1 and #3 (approved by the owner 2026-12-13).
-- #1: clients only read plans and sessions; every write goes through create_plan, so the server-stamped
-- disclaimer time cannot be backdated and an archived plan stays read-only (spec 7.2).
revoke insert, update, delete on public.plans, public.planned_sessions from authenticated;
-- Runs as its owner now that the caller has no write grant; it still writes only auth.uid()'s rows,
-- with search_path = '' set on the function.
alter function public.create_plan(jsonb, jsonb, jsonb, numeric, numeric, boolean) security definer;

-- #3: run_logs.updated_at follows every edit.
create extension if not exists moddatetime with schema extensions;
create trigger run_logs_updated_at before update on public.run_logs
  for each row execute function extensions.moddatetime(updated_at);
