-- planner: sessions.plan_day (optional, immutable, needs a time window). Own fixture ids; counts scoped to them.
begin;
create extension if not exists pgtap with schema extensions;

select plan(15);

select col_type_is('public', 'sessions', 'plan_day', 'date', 'plan_day is a date');
select col_is_null('public', 'sessions', 'plan_day', 'plan_day is optional');

select lives_ok($$insert into public.sessions (id, code, deck, occasion, time_block, time_start, time_end, plan_day) values
  ('d1d1d1d1-0000-0000-0000-000000000001', 'PlannerDay0001', null, 'date', 'dinner', 1140, 1320, '2026-11-28')$$,
  'AT37: day with a time window');
select is((select plan_day::text from public.sessions where id = 'd1d1d1d1-0000-0000-0000-000000000001'),
  '2026-11-28', 'stored as the date only');

select lives_ok($$insert into public.sessions (id, code, deck, occasion, time_block, time_start, time_end) values
  ('d1d1d1d1-0000-0000-0000-000000000002', 'PlannerDay0002', null, 'date', 'dinner', 1140, 1320)$$,
  'timed session with no day');

select throws_ok($$insert into public.sessions (id, code, deck, occasion, plan_day) values
  ('d1d1d1d1-0000-0000-0000-000000000010', 'PlannerDay0010', null, 'family', '2026-11-28')$$,
  '23514', null, 'a day needs a time window');
select throws_ok($$insert into public.sessions (id, code, deck, plan_day) values
  ('d1d1d1d1-0000-0000-0000-000000000011', 'PlannerDay0011', null, '2026-11-28')$$,
  '23514', null, 'a day needs a time window (no occasion)');

select throws_ok($$update public.sessions set plan_day = '2026-11-29' where id = 'd1d1d1d1-0000-0000-0000-000000000001'$$,
  '23514', null, 'AT39: a stored day can''t change');
select throws_ok($$update public.sessions set plan_day = null where id = 'd1d1d1d1-0000-0000-0000-000000000001'$$,
  '23514', null, 'AT39: a stored day can''t be cleared');
select throws_ok($$update public.sessions set plan_day = '2026-11-28' where id = 'd1d1d1d1-0000-0000-0000-000000000002'$$,
  '23514', null, 'AT39: a timed session with no day can''t gain one');

select lives_ok($$update public.sessions set expires_at = expires_at + interval '1 minute' where id = 'd1d1d1d1-0000-0000-0000-000000000001'$$,
  'other columns still update');
select lives_ok($$update public.sessions set plan_day = '2026-11-28' where id = 'd1d1d1d1-0000-0000-0000-000000000001'$$,
  'same value is allowed');

select ok(not has_function_privilege('anon', 'public.sessions_setup_immutable()', 'execute')
  and not has_function_privilege('authenticated', 'public.sessions_setup_immutable()', 'execute'),
  'immutability function not executable by anon or authenticated');

insert into public.sessions (id, code, deck, occasion, time_block, time_start, time_end, plan_day, created_at, expires_at) values
  ('d1d1d1d1-0000-0000-0000-000000000003', 'PlannerDay0003', null, 'date', 'dinner', 1140, 1320, '2026-11-20',
   now() - interval '9 days', now() - interval '2 days');
delete from public.sessions where expires_at < now() - interval '1 day' and id = 'd1d1d1d1-0000-0000-0000-000000000003';
select is((select count(*) from public.sessions where id = 'd1d1d1d1-0000-0000-0000-000000000003'), 0::bigint,
  'AT43: the day goes with the session');

select is((select count(*) from information_schema.columns where table_schema = 'public' and column_name = 'plan_day'),
  2::bigint, 'the day lives only on sessions and saved plans');

select * from finish();
rollback;
