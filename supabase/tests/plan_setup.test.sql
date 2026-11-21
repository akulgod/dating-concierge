-- plan-setup schema: setup columns, checks, immutability. Own fixture ids; counts scoped to them.
begin;
create extension if not exists pgtap with schema extensions;

select plan(23);

insert into public.sessions (id, code, deck) values
  ('c5c5c5c5-0000-0000-0000-000000000001', 'PlanSetup0001', null);

-- 1
select is((select count(*) from public.sessions where id = 'c5c5c5c5-0000-0000-0000-000000000001'
  and occasion is null and time_block is null and time_start is null and time_end is null), 1::bigint,
  'pre-deploy rows: setup columns default null');

-- 2-4
select lives_ok($$insert into public.sessions (id, code, deck, occasion, time_block, time_start, time_end) values
  ('c5c5c5c5-0000-0000-0000-000000000002', 'PlanSetup0002', null, 'birthday', 'custom', 1260, 120)$$,
  'valid custom window across midnight (AT5)');
select lives_ok($$insert into public.sessions (id, code, deck, occasion, time_block, time_start, time_end) values
  ('c5c5c5c5-0000-0000-0000-000000000003', 'PlanSetup0003', null, 'date', 'night', 1140, 60)$$,
  'predefined block stores its times');
select lives_ok($$insert into public.sessions (id, code, deck, occasion) values
  ('c5c5c5c5-0000-0000-0000-000000000004', 'PlanSetup0004', null, 'family')$$,
  'not sure yet');

-- 5-8
select throws_ok($$insert into public.sessions (id, code, deck, occasion) values
  ('c5c5c5c5-0000-0000-0000-000000000010', 'PlanSetup0010', null, 'wedding')$$,
  '23514', null, 'AT8: unknown occasion');
select throws_ok($$insert into public.sessions (id, code, deck, time_block, time_start, time_end) values
  ('c5c5c5c5-0000-0000-0000-000000000011', 'PlanSetup0011', null, 'brunch', 660, 840)$$,
  '23514', null, 'time needs an occasion');
select throws_ok($$insert into public.sessions (id, code, deck, occasion, time_block, time_start) values
  ('c5c5c5c5-0000-0000-0000-000000000012', 'PlanSetup0012', null, 'date', 'custom', 1140)$$,
  '23514', null, 'all or none');
select throws_ok($$insert into public.sessions (id, code, deck, occasion, time_block, time_start, time_end) values
  ('c5c5c5c5-0000-0000-0000-000000000013', 'PlanSetup0013', null, 'date', 'custom', 1275, 1320)$$,
  '23514', null, 'minutes on the half hour: start');
select throws_ok($$insert into public.sessions (id, code, deck, occasion, time_block, time_start, time_end) values
  ('c5c5c5c5-0000-0000-0000-000000000014', 'PlanSetup0014', null, 'date', 'custom', 1140, 1440)$$,
  '23514', null, 'minutes on the half hour: end 1440');

-- 9 window bounds
select throws_ok($$insert into public.sessions (id, code, deck, occasion, time_block, time_start, time_end) values
  ('c5c5c5c5-0000-0000-0000-000000000015', 'PlanSetup0015', null, 'date', 'custom', 1140, 1170)$$,
  '23514', null, 'AT6: 30 minutes too short');
select throws_ok($$insert into public.sessions (id, code, deck, occasion, time_block, time_start, time_end) values
  ('c5c5c5c5-0000-0000-0000-000000000016', 'PlanSetup0016', null, 'date', 'custom', 1140, 1140)$$,
  '23514', null, 'AT6: zero length');
select throws_ok($$insert into public.sessions (id, code, deck, occasion, time_block, time_start, time_end) values
  ('c5c5c5c5-0000-0000-0000-000000000017', 'PlanSetup0017', null, 'date', 'custom', 420, 1170)$$,
  '23514', null, 'AT6: 12.5 hours too long');
select lives_ok($$insert into public.sessions (id, code, deck, occasion, time_block, time_start, time_end) values
  ('c5c5c5c5-0000-0000-0000-000000000018', 'PlanSetup0018', null, 'date', 'custom', 1140, 1200)$$,
  'AT6: 1 hour inserts');
select lives_ok($$insert into public.sessions (id, code, deck, occasion, time_block, time_start, time_end) values
  ('c5c5c5c5-0000-0000-0000-000000000019', 'PlanSetup0019', null, 'date', 'custom', 420, 1140)$$,
  'AT6: 12 hours inserts');

-- 10-12 immutability
select throws_ok($$update public.sessions set occasion = 'date' where id = 'c5c5c5c5-0000-0000-0000-000000000002'$$,
  '23514', null, 'AT12: occasion can''t change');
select throws_ok($$update public.sessions set time_start = 1200, time_end = 1320 where id = 'c5c5c5c5-0000-0000-0000-000000000002'$$,
  '23514', null, 'AT12: time can''t change');
select throws_ok($$update public.sessions set time_block = null, time_start = null, time_end = null where id = 'c5c5c5c5-0000-0000-0000-000000000002'$$,
  '23514', null, 'AT12: time can''t be cleared');
select throws_ok($$update public.sessions set occasion = 'date' where id = 'c5c5c5c5-0000-0000-0000-000000000001'$$,
  '23514', null, 'AT12: pre-deploy row can''t gain an occasion');

-- 13
select lives_ok($$update public.sessions set expires_at = expires_at + interval '1 minute' where id = 'c5c5c5c5-0000-0000-0000-000000000002'$$,
  'other columns still update');
select lives_ok($$update public.sessions set occasion = 'birthday' where id = 'c5c5c5c5-0000-0000-0000-000000000002'$$,
  'setting occasion to its current value is fine');

-- 14
delete from public.sessions where id = 'c5c5c5c5-0000-0000-0000-000000000002';
select is((select count(*) from public.sessions where id = 'c5c5c5c5-0000-0000-0000-000000000002'), 0::bigint,
  'AT65: deleted with the session');

-- 15
select ok(not has_function_privilege('anon', 'public.sessions_setup_immutable()', 'execute'),
  'trigger function not executable by anon');
select ok(not has_function_privilege('authenticated', 'public.sessions_setup_immutable()', 'execute'),
  'trigger function not executable by authenticated');

select * from finish();
rollback;
