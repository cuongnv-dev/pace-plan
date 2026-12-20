-- Every public table has RLS and a user_id that cascades from auth.users (Review Focus 2).
-- The catalog checks read pg_class, so a table added later is covered without editing this file.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

select has_table('public', 'results', 'results exists');
select has_table('public', 'vdot_history', 'vdot_history exists');
select has_table('public', 'plans', 'plans exists');
select has_table('public', 'planned_sessions', 'planned_sessions exists');
select has_table('public', 'run_logs', 'run_logs exists');
select has_table('public', 'profiles', 'profiles exists');

select is_empty(
  $$select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity$$,
  'every public table has RLS enabled');

select is_empty(
  $$select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and not exists (
        select 1 from pg_constraint k
        join pg_attribute a on a.attrelid = k.conrelid and a.attnum = any (k.conkey)
        where k.conrelid = c.oid and k.contype = 'f' and a.attname = 'user_id'
          and k.confrelid = 'auth.users'::regclass and k.confdeltype = 'c')$$,
  'every public table has user_id → auth.users on delete cascade');

select is_empty(
  $$select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and has_table_privilege('anon', c.oid, 'select')$$,
  'anon has no access to any public table');

-- Deleting a user removes all their rows.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
insert into public.results (user_id, distance_m, duration_s, result_date, source)
  values ('00000000-0000-0000-0000-00000000000b', 5000, 1157, '2026-12-01', 'pace');
insert into public.vdot_history (user_id, vdot) values ('00000000-0000-0000-0000-00000000000b', 52.0);
insert into public.plans (id, user_id, input, weeks, peak_km, max_long_run_km, disclaimer_accepted_at)
  overriding system value
  values (900, '00000000-0000-0000-0000-00000000000b', '{}', '[]', 40, 16, now());
insert into public.planned_sessions (id, user_id, plan_id, week_index, session_date, kind, steps)
  overriding system value
  values (901, '00000000-0000-0000-0000-00000000000b', 900, 1, '2027-01-04', 'easy', '[]');
insert into public.run_logs (user_id, session_id, run_date, distance_m, duration_s, feel, health_uuid, started_at)
  values ('00000000-0000-0000-0000-00000000000b', 901, '2027-01-04', 8000, 2880, 'ok', gen_random_uuid(), '2027-01-04 07:00+00');
insert into public.profiles (user_id, display_name) values ('00000000-0000-0000-0000-00000000000b', 'B');
delete from auth.users where id = '00000000-0000-0000-0000-00000000000b';
select is(
  (select (select count(*) from public.results where user_id = '00000000-0000-0000-0000-00000000000b')
        + (select count(*) from public.vdot_history where user_id = '00000000-0000-0000-0000-00000000000b')
        + (select count(*) from public.plans where user_id = '00000000-0000-0000-0000-00000000000b')
        + (select count(*) from public.planned_sessions where user_id = '00000000-0000-0000-0000-00000000000b')
        + (select count(*) from public.run_logs where user_id = '00000000-0000-0000-0000-00000000000b')
        + (select count(*) from public.profiles where user_id = '00000000-0000-0000-0000-00000000000b')),
  0::bigint, 'deleting a user deletes every row of theirs');

select * from finish();
rollback;
