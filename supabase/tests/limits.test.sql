-- The edges of the checks on runs, results, VDOTs, weight and plan size, as a signed-in user writes them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

-- One run with the given values; the rest of the row is always good.
create function pg_temp.add_run(p_distance numeric, p_duration integer, p_hr smallint, p_free boolean default false, p_session bigint default null)
returns void language sql as $$
  insert into public.run_logs (user_id, run_date, distance_m, duration_s, avg_hr, health_uuid, started_at, free_run, session_id)
  values ('00000000-0000-0000-0000-00000000000a', '2027-01-04', p_distance, p_duration, p_hr, gen_random_uuid(), '2027-01-04 07:00+00', p_free, p_session);
$$;
create function pg_temp.add_result(p_distance numeric, p_duration integer) returns void language sql as $$
  insert into public.results (user_id, distance_m, duration_s, result_date, source)
  values ('00000000-0000-0000-0000-00000000000a', p_distance, p_duration, '2026-12-01', 'pace');
$$;
create function pg_temp.add_vdot(p_vdot numeric) returns void language sql as $$
  insert into public.vdot_history (user_id, vdot) values ('00000000-0000-0000-0000-00000000000a', p_vdot);
$$;
-- A plan of p_count sessions on days in a row, padded in its input to p_bytes in all (as create_plan counts them).
create function pg_temp.add_plan(p_count integer, p_bytes integer default null) returns bigint language plpgsql as $$
declare
  v_sessions jsonb := (select jsonb_agg(jsonb_build_object('week_index', i / 7, 'session_date', date '2027-01-04' + i, 'kind', 'easy', 'steps', '[{}]'::jsonb))
                       from generate_series(0, p_count - 1) as i);
  v_empty integer := octet_length(jsonb_build_object('x', '')::text) + octet_length('[{}]') + octet_length(v_sessions::text);
begin
  return public.create_plan(jsonb_build_object('x', repeat('a', coalesce(p_bytes - v_empty, 0))), '[{}]', v_sessions, 40, 16, true);
end;
$$;

-- Heart rate
select throws_ok('select pg_temp.add_run(8000, 2700, 29::smallint)', '23514', null, 'avg_hr 29 is refused');
select lives_ok('select pg_temp.add_run(8000, 2700, 30::smallint)', 'avg_hr 30 is accepted');
select lives_ok('select pg_temp.add_run(8000, 2700, 250::smallint)', 'avg_hr 250 is accepted');
select throws_ok('select pg_temp.add_run(8000, 2700, 251::smallint)', '23514', null, 'avg_hr 251 is refused');
select lives_ok('select pg_temp.add_run(8000, 2700, null)', 'a run without heart rate is accepted');

-- Distance and time
select throws_ok('select pg_temp.add_run(0, 2700, null)', '23514', null, 'a run of 0 m is refused');
select throws_ok('select pg_temp.add_run(-1, 2700, null)', '23514', null, 'a run of -1 m is refused');
select throws_ok('select pg_temp.add_run(8000, 0, null)', '23514', null, 'a run of 0 s is refused');
select throws_ok('select pg_temp.add_run(8000, -1, null)', '23514', null, 'a run of -1 s is refused');
select lives_ok('select pg_temp.add_run(1, 1, null)', 'a run of 1 m in 1 s is accepted');
select throws_ok('select pg_temp.add_result(0, 1200)', '23514', null, 'a result of 0 m is refused');
select throws_ok('select pg_temp.add_result(-1, 1200)', '23514', null, 'a result of -1 m is refused');
select throws_ok('select pg_temp.add_result(5000, 0)', '23514', null, 'a result of 0 s is refused');
select throws_ok('select pg_temp.add_result(5000, -1)', '23514', null, 'a result of -1 s is refused');
select throws_ok('select pg_temp.add_vdot(0)', '23514', null, 'VDOT 0 is refused');
select throws_ok('select pg_temp.add_vdot(-1)', '23514', null, 'VDOT -1 is refused');

-- Size of a plan
select lives_ok('select pg_temp.add_plan(400)', 'a plan of 400 sessions is accepted');
select is((select count(*) from public.planned_sessions), 400::bigint, 'all 400 sessions are stored');
select throws_ok('select pg_temp.add_plan(401)', '22023', null, 'a plan of 401 sessions is refused');
select lives_ok('select pg_temp.add_plan(183, 200000)', 'a plan of exactly 200,000 bytes is accepted');
select throws_ok('select pg_temp.add_plan(183, 200001)', '22023', null, 'a plan of 200,001 bytes is refused');
select is((select count(*) from public.plans where status = 'active'), 1::bigint, 'the refused plans archived nothing: one is active');

-- Free runs
select throws_ok(
  $$select pg_temp.add_run(8000, 2700, null, true, (select min(id) from public.planned_sessions))$$,
  '23514', null, 'a free run cannot hold a session');
select lives_ok('select pg_temp.add_run(8000, 2700, null, true)', 'a free run without a session is accepted');

-- Not a number, and without end. In Postgres both are greater than 0, so "> 0" alone lets them through.
select throws_ok($$select pg_temp.add_run('NaN', 2700, null)$$, '23514', null, 'a run of NaN m is refused');
select throws_ok($$select pg_temp.add_run('Infinity', 2700, null)$$, '23514', null, 'a run of Infinity m is refused');
select throws_ok($$select pg_temp.add_result('NaN', 1200)$$, '23514', null, 'a result of NaN m is refused');
select throws_ok($$select pg_temp.add_result('Infinity', 1200)$$, '23514', null, 'a result of Infinity m is refused');
select throws_ok($$select pg_temp.add_vdot('NaN')$$, '23514', null, 'VDOT NaN is refused');
select throws_ok($$select pg_temp.add_vdot('Infinity')$$, '22003', null, 'VDOT Infinity is refused');
select throws_ok(
  $$insert into public.profiles (user_id, weight_kg) values ('00000000-0000-0000-0000-00000000000a', 'NaN')$$,
  '23514', null, 'a weight of NaN kg is refused');
select throws_ok($$select pg_temp.add_run('-Infinity', 2700, null)$$, '23514', null, 'a run of -Infinity m is refused');

-- A day without end, which the app cannot read as a date
select throws_ok(
  $$insert into public.run_logs (user_id, run_date, distance_m, duration_s, health_uuid, started_at)
    values ('00000000-0000-0000-0000-00000000000a', 'infinity', 8000, 2700, gen_random_uuid(), '2027-01-04 07:00+00')$$,
  '23514', null, 'a run on no day is refused');
select throws_ok(
  $$insert into public.run_logs (user_id, run_date, distance_m, duration_s, health_uuid, started_at)
    values ('00000000-0000-0000-0000-00000000000a', '2027-01-04', 8000, 2700, gen_random_uuid(), '-infinity')$$,
  '23514', null, 'a run without a start is refused');
select throws_ok(
  $$insert into public.run_logs (user_id, run_date, distance_m, duration_s, health_uuid, started_at, ended_at)
    values ('00000000-0000-0000-0000-00000000000a', '2027-01-04', 8000, 2700, gen_random_uuid(), '2027-01-04 07:00+00', 'infinity')$$,
  '23514', null, 'a run that never ends is refused');
select lives_ok(
  $$insert into public.run_logs (user_id, run_date, distance_m, duration_s, health_uuid, started_at, ended_at)
    values ('00000000-0000-0000-0000-00000000000a', '2027-01-04', 8000, 2700, gen_random_uuid(), '2027-01-04 07:00+00', '2027-01-04 08:00+00')$$,
  'a run with its end is accepted');
select throws_ok(
  $$insert into public.results (user_id, distance_m, duration_s, result_date, source)
    values ('00000000-0000-0000-0000-00000000000a', 5000, 1200, 'infinity', 'pace')$$,
  '23514', null, 'a result on no day is refused');
select throws_ok(
  $$insert into public.vdot_history (user_id, vdot, applied_on) values ('00000000-0000-0000-0000-00000000000a', 50, 'infinity')$$,
  '23514', null, 'a VDOT applied on no day is refused');

-- The same result, or the VDOT of one result, never counts twice.
select lives_ok('select pg_temp.add_result(5000, 1200)', 'a result is accepted');
select throws_ok('select pg_temp.add_result(5000.0, 1200)', '23505', null, 'the same result again is refused');
select lives_ok('select pg_temp.add_result(5000, 1201)', 'a result one second slower is accepted');
insert into public.vdot_history (user_id, vdot, result_id)
  select '00000000-0000-0000-0000-00000000000a', 50, id from public.results where duration_s = 1200;
select throws_ok(
  $$insert into public.vdot_history (user_id, vdot, result_id)
    select '00000000-0000-0000-0000-00000000000a', 51, id from public.results where duration_s = 1200$$,
  '23505', null, 'a second VDOT of one result is refused');
select lives_ok('select pg_temp.add_vdot(50) from generate_series(1, 2)', 'VDOTs without a result may be many');

select * from finish();
rollback;
