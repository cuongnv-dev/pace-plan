-- Plans and sessions are written only through create_plan (audit #1); run_logs.updated_at follows edits (audit #3).
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

create temp table ids (plan_id bigint) on commit drop;
grant all on ids to authenticated;

select lives_ok(
  $$insert into ids select public.create_plan('{}', '[{}]',
    '[{"week_index":1,"session_date":"2027-01-04","kind":"easy","steps":[{}]}]', 40, 16, true)$$,
  'create_plan still writes a plan');

select throws_ok(
  $$update public.plans set disclaimer_accepted_at = '2020-01-01' where id = (select plan_id from ids)$$,
  '42501', null, 'the disclaimer time cannot be backdated');
select throws_ok(
  $$insert into public.plans (user_id, input, weeks, peak_km, max_long_run_km, disclaimer_accepted_at)
    values ('00000000-0000-0000-0000-00000000000a', '{}', '[]', 40, 16, now())$$,
  '42501', null, 'a plan cannot be inserted around create_plan');
select throws_ok($$delete from public.plans where id = (select plan_id from ids)$$, '42501', null, 'a plan cannot be deleted');
select throws_ok(
  $$update public.planned_sessions set kind = 'long' where plan_id = (select plan_id from ids)$$,
  '42501', null, 'a session cannot be changed');
select throws_ok(
  $$delete from public.planned_sessions where plan_id = (select plan_id from ids)$$, '42501', null, 'a session cannot be deleted');
select is((select count(*) from public.planned_sessions where plan_id = (select plan_id from ids)), 1::bigint,
  'the user still reads their sessions');

select lives_ok(
  $$select public.create_plan('{}', '[{}]', '[{"week_index":1,"session_date":"2027-02-01","kind":"easy","steps":[{}]}]', 40, 16, true)$$,
  'a second create_plan still archives and replaces');
select is((select status from public.plans where id = (select plan_id from ids)), 'archived', 'the old plan is archived');

-- now() is fixed inside this transaction, so the log starts in the past and an edit must move updated_at to now().
insert into public.run_logs (user_id, run_date, distance_m, duration_s, feel, health_uuid, started_at, created_at, updated_at)
  values ('00000000-0000-0000-0000-00000000000a', '2027-01-04', 5000, 1800, 'ok', gen_random_uuid(), '2027-01-04 07:00+00', '2020-01-01', '2020-01-01');
update public.run_logs set notes = 'windy' where user_id = '00000000-0000-0000-0000-00000000000a';
select is((select updated_at from public.run_logs where notes = 'windy'), now(), 'editing a log moves updated_at');

select * from finish();
rollback;
