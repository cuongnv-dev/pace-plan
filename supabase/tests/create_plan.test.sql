-- create_plan writes a plan and its sessions in one transaction (D3f, Review Focus 3).
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

create temp table ids (n int, plan_id bigint) on commit drop;
grant all on ids to authenticated;

-- First plan: 2 sessions.
insert into ids select 1, public.create_plan(
  '{"goal":"HM"}', '[{"index":1}]',
  '[{"week_index":1,"session_date":"2027-01-04","kind":"easy","steps":[{}]},
    {"week_index":1,"session_date":"2027-01-10","kind":"long","steps":[{}]}]',
  40, 16, true);
select isnt((select plan_id from ids where n = 1), null, 'returns the new plan id');
select is((select status from public.plans where id = (select plan_id from ids where n = 1)), 'active', 'the new plan is active');
select is((select count(*) from public.planned_sessions where plan_id = (select plan_id from ids where n = 1)), 2::bigint,
  'every session is written');
select is((select disclaimer_accepted_at from public.plans where id = (select plan_id from ids where n = 1)), now(),
  'the server stores the disclaimer time (final review A)');

-- Second plan archives the first.
insert into ids select 2, public.create_plan(
  '{"goal":"FM"}', '[{}]', '[{"week_index":1,"session_date":"2027-02-01","kind":"easy","steps":[{}]}]', 50, 20, true);
select is((select status from public.plans where id = (select plan_id from ids where n = 1)), 'archived', 'the old plan is archived');
select is((select count(*) from public.plans where status = 'active'), 1::bigint, 'one plan stays active');

-- A failed create leaves nothing behind and keeps the active plan.
select throws_ok(
  $$select public.create_plan('{}', '[{}]',
    '[{"week_index":1,"session_date":"2027-03-01","kind":"easy","steps":[{}]},
      {"week_index":1,"session_date":"2027-03-01","kind":"long","steps":[{}]}]', 40, 16, true)$$,
  '23505', null, 'two sessions on one date fail');
select results_eq(
  $$select (select count(*) from public.plans), (select status from public.plans where id = (select plan_id from ids where n = 2))$$,
  $$values (2::bigint, 'active'::text)$$,
  'a failed create adds no plan and keeps the active one');
select throws_ok(
  $$select public.create_plan('{}', '[{}]', '[{"week_index":1,"session_date":"2027-03-01","kind":"easy","steps":[{}]}]', 40, 16, false)$$,
  '22023', null, 'no plan unless the disclaimer is accepted');
select throws_ok(
  $$select public.create_plan('{}', '[{}]', '[{"week_index":1,"session_date":"2027-03-01","kind":"easy","steps":[{}]}]', 40, 16, null)$$,
  '22023', null, 'no plan when acceptance is missing');
-- Final review B: an empty session list must not replace the active plan.
select throws_ok($$select public.create_plan('{}', '[{}]', '[]', 40, 16, true)$$, '22023', null, 'no plan without sessions');
select throws_ok($$select public.create_plan('{}', '[{}]', null, 40, 16, true)$$, '22023', null, 'no plan when sessions are missing');
select results_eq(
  $$select (select count(*) from public.plans), (select status from public.plans where id = (select plan_id from ids where n = 2))$$,
  $$values (2::bigint, 'active'::text)$$,
  'a rejected create keeps the active plan');

-- Size limits: the biggest plan the app makes has 158 sessions and 39 kB.
select throws_ok(
  $$select public.create_plan('{}', '[{}]', (select jsonb_agg(jsonb_build_object('week_index', 1, 'session_date', '2027-01-01'::date + i,
    'kind', 'easy', 'steps', '[{}]'::jsonb)) from generate_series(1, 401) i), 40, 16, true)$$,
  '22023', 'create_plan got a plan that is too large', 'no plan with more than 400 sessions');
select throws_ok(
  $$select public.create_plan(jsonb_build_object('goal', repeat('x', 200000)), '[{}]',
    '[{"week_index":1,"session_date":"2027-03-01","kind":"easy","steps":[{}]}]', 40, 16, true)$$,
  '22023', 'create_plan got a plan that is too large', 'no plan of more than 200 kB');
select results_eq(
  $$select (select count(*) from public.plans), (select status from public.plans where id = (select plan_id from ids where n = 2))$$,
  $$values (2::bigint, 'active'::text)$$,
  'a plan that is too large keeps the active plan');
-- What the app cannot read is refused before the active plan is archived.
create function pg_temp.odd_plan(
  p_input jsonb default '{}', p_weeks jsonb default '[{}]',
  p_sessions jsonb default '[{"week_index":1,"session_date":"2027-03-01","kind":"easy","steps":[{}]}]',
  p_peak numeric default 40, p_long numeric default 16
) returns bigint language sql as $$ select public.create_plan(p_input, p_weeks, p_sessions, p_peak, p_long, true); $$;
select throws_ok($$select pg_temp.odd_plan(p_input => '[]')$$, '22023', null, 'no plan when the input is a list');
select throws_ok($$select pg_temp.odd_plan(p_input => null)$$, '22023', null, 'no plan without an input');
select throws_ok($$select pg_temp.odd_plan(p_weeks => '{}')$$, '22023', null, 'no plan when the weeks are an object');
select throws_ok($$select pg_temp.odd_plan(p_weeks => '[]')$$, '22023', null, 'no plan without weeks');
select throws_ok($$select pg_temp.odd_plan(p_weeks => null)$$, '22023', null, 'no plan when the weeks are missing');
select throws_ok($$select pg_temp.odd_plan(p_weeks => '[{}, 1]')$$, '22023', null, 'no plan when a week is a number');
select throws_ok($$select pg_temp.odd_plan(p_sessions => '{}')$$, '22023', null, 'no plan when the sessions are an object');
select throws_ok(
  $$select pg_temp.odd_plan(p_sessions => '[{"week_index":1,"session_date":"2027-03-01","kind":"easy","steps":{}}]')$$,
  '22023', null, 'no plan when steps are an object');
select throws_ok(
  $$select pg_temp.odd_plan(p_sessions => '[{"week_index":1,"session_date":"2027-03-01","kind":"easy","steps":[]}]')$$,
  '22023', null, 'no plan when a session has no steps');
select throws_ok(
  $$select pg_temp.odd_plan(p_sessions => '[{"week_index":1,"session_date":"2027-03-01","kind":"easy","steps":[{}]},
    {"week_index":1,"session_date":"2027-03-02","kind":"easy"}]')$$,
  '22023', null, 'no plan when steps are missing in one session');
select throws_ok($$select pg_temp.odd_plan(p_peak => 'NaN')$$, '22023', null, 'no plan of NaN km');
select throws_ok($$select pg_temp.odd_plan(p_peak => null)$$, '22023', null, 'no plan without its km');
select throws_ok($$select pg_temp.odd_plan(p_long => 'Infinity')$$, '22023', null, 'no plan with a long run of Infinity km');
select throws_ok($$select pg_temp.odd_plan(p_long => '-Infinity')$$, '22023', null, 'no plan with a long run of -Infinity km');
select throws_ok(
  $$select pg_temp.odd_plan(p_sessions => '[{"week_index":1,"session_date":"infinity","kind":"easy","steps":[{}]}]')$$,
  '23514', null, 'no plan with a session on no day');
select results_eq(
  $$select (select count(*) from public.plans), (select status from public.plans where id = (select plan_id from ids where n = 2))$$,
  $$values (2::bigint, 'active'::text)$$,
  'a plan the app cannot read keeps the active plan');

select lives_ok(
  $$select public.create_plan('{}', '[{}]', (select jsonb_agg(jsonb_build_object('week_index', 1, 'session_date', '2027-01-01'::date + i,
    'kind', 'easy', 'steps', '[{}]'::jsonb)) from generate_series(1, 400) i), 40, 16, true)$$,
  '400 sessions are accepted');

-- B sees none of A's plans.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*) from public.plans), 0::bigint, 'B sees none of A''s plans');

-- Signed out: cannot call it.
reset role;
set local role anon;
select throws_ok($$select public.create_plan('{}', '[{}]', '[]', 40, 16, true)$$, '42501', null, 'anon cannot create a plan');

select * from finish();
rollback;
