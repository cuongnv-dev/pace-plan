-- User A never sees or touches user B's rows (Review Focus 1). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- A = ...a, B = ...b. Rows of B are inserted as the owner (RLS bypassed), before switching to A.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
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

-- Act as A.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select is((select count(*) from public.results), 0::bigint, 'A sees none of B''s results');
select is((select count(*) from public.vdot_history), 0::bigint, 'A sees none of B''s VDOT history');
select is((select count(*) from public.plans), 0::bigint, 'A sees none of B''s plans');
select is((select count(*) from public.planned_sessions), 0::bigint, 'A sees none of B''s sessions');
select is((select count(*) from public.run_logs), 0::bigint, 'A sees none of B''s logs');

select throws_ok(
  $$insert into public.planned_sessions (user_id, plan_id, week_index, session_date, kind, steps)
    values ('00000000-0000-0000-0000-00000000000a', 900, 1, '2027-01-05', 'easy', '[]')$$,
  '42501', null, 'A cannot add a session to B''s plan');
select throws_ok(
  $$insert into public.run_logs (user_id, session_id, run_date, distance_m, duration_s, feel, health_uuid, started_at)
    values ('00000000-0000-0000-0000-00000000000a', 901, '2027-01-04', 5000, 1800, 'ok', gen_random_uuid(), '2027-01-04 07:00+00')$$,
  '42501', null, 'A cannot log against B''s session');
select throws_ok(
  $$insert into public.results (user_id, distance_m, duration_s, result_date, source)
    values ('00000000-0000-0000-0000-00000000000b', 5000, 1200, '2026-12-01', 'pace')$$,
  '42501', null, 'A cannot write a row owned by B');
select is_empty(
  $$update public.results set user_id = '00000000-0000-0000-0000-00000000000a'
    where user_id = '00000000-0000-0000-0000-00000000000b' returning id$$,
  'A cannot take over B''s rows');
select throws_ok($$delete from public.plans where id = 900$$, '42501', null, 'A cannot delete B''s plan');

-- Positive control: A can write and read their own rows, so the zeros above are not vacuous.
select lives_ok(
  $$insert into public.results (user_id, distance_m, duration_s, result_date, source)
    values ('00000000-0000-0000-0000-00000000000a', 10000, 2400, '2026-12-01', 'pace')$$,
  'A can add their own result');
select is((select count(*) from public.results), 1::bigint, 'A sees their own result');

select is((select count(*) from public.profiles), 0::bigint, 'A sees none of B''s profiles');
select throws_ok(
  $$insert into public.profiles (user_id, display_name) values ('00000000-0000-0000-0000-00000000000b', 'x')$$,
  '42501', null, 'A cannot write a profile owned by B');
select lives_ok(
  $$insert into public.profiles (user_id, display_name) values ('00000000-0000-0000-0000-00000000000a', 'A')
    on conflict (user_id) do update set display_name = excluded.display_name$$,
  'A can upsert their own profile');
select is((select count(*) from public.profiles), 1::bigint, 'A reads their own profile');

-- Signed out: no access at all.
reset role;
set local role anon;
select throws_ok(
  $$insert into public.results (user_id, distance_m, duration_s, result_date, source)
    values ('00000000-0000-0000-0000-00000000000a', 5000, 1200, '2026-12-01', 'pace')$$,
  '42501', null, 'anon cannot write');

select * from finish();
rollback;
