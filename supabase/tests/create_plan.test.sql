-- create_plan writes a plan and its sessions in one transaction (D3f, Review Focus 3).
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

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
  '[{"week_index":1,"session_date":"2027-01-04","kind":"easy","steps":[]},
    {"week_index":1,"session_date":"2027-01-10","kind":"long","steps":[]}]',
  40, 16, now());
select isnt((select plan_id from ids where n = 1), null, 'returns the new plan id');
select is((select status from public.plans where id = (select plan_id from ids where n = 1)), 'active', 'the new plan is active');
select is((select count(*) from public.planned_sessions where plan_id = (select plan_id from ids where n = 1)), 2::bigint,
  'every session is written');
select is((select disclaimer_accepted_at is not null from public.plans where id = (select plan_id from ids where n = 1)), true,
  'the disclaimer time is stored');

-- Second plan archives the first.
insert into ids select 2, public.create_plan(
  '{"goal":"FM"}', '[]', '[{"week_index":1,"session_date":"2027-02-01","kind":"easy","steps":[]}]', 50, 20, now());
select is((select status from public.plans where id = (select plan_id from ids where n = 1)), 'archived', 'the old plan is archived');
select is((select count(*) from public.plans where status = 'active'), 1::bigint, 'one plan stays active');

-- A failed create leaves nothing behind and keeps the active plan.
select throws_ok(
  $$select public.create_plan('{}', '[]',
    '[{"week_index":1,"session_date":"2027-03-01","kind":"easy","steps":[]},
      {"week_index":1,"session_date":"2027-03-01","kind":"long","steps":[]}]', 40, 16, now())$$,
  '23505', null, 'two sessions on one date fail');
select results_eq(
  $$select (select count(*) from public.plans), (select status from public.plans where id = (select plan_id from ids where n = 2))$$,
  $$values (2::bigint, 'active'::text)$$,
  'a failed create adds no plan and keeps the active one');
select throws_ok(
  $$select public.create_plan('{}', '[]', '[]', 40, 16, null)$$,
  '23502', null, 'no plan without the disclaimer time');

-- B sees none of A's plans.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*) from public.plans), 0::bigint, 'B sees none of A''s plans');

-- Signed out: cannot call it.
reset role;
set local role anon;
select throws_ok($$select public.create_plan('{}', '[]', '[]', 40, 16, now())$$, '42501', null, 'anon cannot create a plan');

select * from finish();
rollback;
