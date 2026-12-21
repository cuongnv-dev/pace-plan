-- Synced runs (Plan 5 D3): one row per Apple Health workout and user, free runs, and swapping a session's run.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
insert into public.plans (id, user_id, input, weeks, peak_km, max_long_run_km, disclaimer_accepted_at)
  overriding system value
  values (900, '00000000-0000-0000-0000-00000000000b', '{}', '[]', 40, 16, now());
insert into public.planned_sessions (id, user_id, plan_id, week_index, session_date, kind, steps)
  overriding system value
  values (901, '00000000-0000-0000-0000-00000000000b', 900, 1, '2027-01-04', 'easy', '[]');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

create temp table ids (plan_id bigint, s1 bigint) on commit drop;
grant all on ids to authenticated;
insert into ids (plan_id) select public.create_plan('{}', '[{}]',
  '[{"week_index":1,"session_date":"2027-01-04","kind":"easy","steps":[{}]}]', 40, 16, true);
update ids set s1 = (select id from public.planned_sessions where plan_id = ids.plan_id);

insert into public.run_logs (user_id, run_date, distance_m, duration_s, health_uuid, started_at) values
  ('00000000-0000-0000-0000-00000000000a', '2027-01-04', 8000, 2700, '11111111-1111-1111-1111-111111111111', '2027-01-04 07:00+00');

select throws_ok(
  $$insert into public.run_logs (user_id, run_date, distance_m, duration_s, health_uuid, started_at)
    values ('00000000-0000-0000-0000-00000000000a', '2027-01-04', 8000, 2700, '11111111-1111-1111-1111-111111111111', '2027-01-04 07:00+00')$$,
  '23505', null, 'the same health_uuid twice for one user is refused');
select lives_ok(
  $$select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true)$$,
  'switch to B');
select lives_ok(
  $$insert into public.run_logs (user_id, run_date, distance_m, duration_s, health_uuid, started_at)
    values ('00000000-0000-0000-0000-00000000000b', '2027-01-04', 8000, 2700, '11111111-1111-1111-1111-111111111111', '2027-01-04 07:00+00')$$,
  'the same health_uuid for another user is accepted');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select throws_ok(
  $$insert into public.run_logs (user_id, run_date, distance_m, duration_s, health_uuid, started_at, free_run, session_id)
    values ('00000000-0000-0000-0000-00000000000a', '2027-01-04', 5000, 1800, gen_random_uuid(), '2027-01-04 17:00+00', true, (select s1 from ids))$$,
  '23514', null, 'a free run cannot hold a session');

-- Run 1 holds the session, run 2 is a free run; they swap in one statement, the released row first.
update public.run_logs set session_id = (select s1 from ids) where health_uuid = '11111111-1111-1111-1111-111111111111';
insert into public.run_logs (user_id, run_date, distance_m, duration_s, health_uuid, started_at, free_run)
  values ('00000000-0000-0000-0000-00000000000a', '2027-01-04', 5000, 1800, '22222222-2222-2222-2222-222222222222', '2027-01-04 17:00+00', true);
select lives_ok(
  $$insert into public.run_logs (user_id, run_date, distance_m, duration_s, health_uuid, started_at, session_id, free_run) values
    ('00000000-0000-0000-0000-00000000000a', '2027-01-04', 8000, 2700, '11111111-1111-1111-1111-111111111111', '2027-01-04 07:00+00', null, true),
    ('00000000-0000-0000-0000-00000000000a', '2027-01-04', 5000, 1800, '22222222-2222-2222-2222-222222222222', '2027-01-04 17:00+00', (select s1 from ids), false)
    on conflict (user_id, health_uuid) do update
      set session_id = excluded.session_id, free_run = excluded.free_run$$,
  'two runs swap a session in one upsert');
select is(
  (select health_uuid::text from public.run_logs where session_id = (select s1 from ids)),
  '22222222-2222-2222-2222-222222222222', 'the session now holds run 2');

select throws_ok(
  $$insert into public.run_logs (user_id, run_date, distance_m, duration_s, health_uuid, started_at, session_id)
    values ('00000000-0000-0000-0000-00000000000a', '2027-01-04', 5000, 1800, gen_random_uuid(), '2027-01-04 17:00+00', 901)$$,
  '42501', null, 'A cannot match a run to a session of B');

select lives_ok(
  $$update public.run_logs set notes = repeat('x', 2000) where health_uuid = '11111111-1111-1111-1111-111111111111'$$,
  'notes of 2000 characters are accepted');
select throws_ok(
  $$update public.run_logs set notes = repeat('x', 2001) where health_uuid = '11111111-1111-1111-1111-111111111111'$$,
  '23514', null, 'longer notes are refused');

select * from finish();
rollback;
