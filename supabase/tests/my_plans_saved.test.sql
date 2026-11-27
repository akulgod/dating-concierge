-- Saved plans, snapshot, redeem, and the Show-matches request limit. Own fixture ids.
begin;
create extension if not exists pgtap with schema extensions;

select plan(69);

insert into auth.users (id, instance_id, aud, role, email, is_anonymous, is_sso_user, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select ('f2f2f2f2-0000-0000-0000-00000000000' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  'mp0' || n || '@example.invalid', false, false, '{}', '{}', now(), now()
from generate_series(1, 2) n;

insert into public.sessions (id, code, deck, group_size, occasion, time_block, time_start, time_end, plan_day) values
  ('f2f2f2f2-1111-0000-0000-000000000001', 'SavedPlan001', null, 2, 'date', 'dinner', 1080, 1260, current_date + 2);
insert into public.sessions (id, code, deck, group_size, created_at, expires_at) values
  ('f2f2f2f2-1111-0000-0000-000000000002', 'SavedPlan002', null, 2, now() - interval '9 days', now() - interval '2 days'),
  ('f2f2f2f2-1111-0000-0000-000000000003', 'SavedPlan003', null, 2, now(), now() + interval '7 days');
insert into public.participants (id, session_id, role, token_hash) values
  ('f2f2f2f2-2222-0000-0000-0000000000a1', 'f2f2f2f2-1111-0000-0000-000000000001', 'creator', repeat('a', 64)),
  ('f2f2f2f2-2222-0000-0000-0000000000a2', 'f2f2f2f2-1111-0000-0000-000000000001', 'guest', repeat('b', 64)),
  ('f2f2f2f2-2222-0000-0000-0000000000a3', 'f2f2f2f2-1111-0000-0000-000000000002', 'creator', repeat('c', 64)),
  ('f2f2f2f2-2222-0000-0000-0000000000a4', 'f2f2f2f2-1111-0000-0000-000000000003', 'creator', repeat('d', 64));

-- Shape
select is(array(select column_name::text from information_schema.columns where table_schema='public' and table_name='saved_plans' order by 1),
  array['group_size','id','match_ids','match_kinds','match_source','occasion','participant_id','plan_day','saved_at','time_block','time_end','time_start','user_id'],
  'only the allowed columns on saved_plans');
select is(array(select column_name::text from information_schema.columns where table_schema='public' and table_name='plan_match_requests' order by 1),
  array['created_at','id','user_id'], 'only the allowed columns on plan_match_requests');
select is((select confdeltype::text from pg_constraint where conrelid = 'public.saved_plans'::regclass and contype = 'f' and confrelid = 'auth.users'::regclass), 'c', 'saved_plans user FK cascades');
select is((select confdeltype::text from pg_constraint where conrelid = 'public.plan_match_requests'::regclass and contype = 'f' and confrelid = 'auth.users'::regclass), 'c', 'requests user FK cascades');
select is((select confdeltype::text from pg_constraint where conrelid = 'public.saved_plans'::regclass and contype = 'f' and confrelid = 'public.participants'::regclass), 'n', 'participant FK sets null');
select is((select count(*)::int from pg_constraint where conrelid = 'public.saved_plans'::regclass and contype = 'u'), 1, 'participant_id unique');
select ok((select relrowsecurity from pg_class where oid = 'public.saved_plans'::regclass), 'RLS on saved_plans');
select ok((select relrowsecurity from pg_class where oid = 'public.plan_match_requests'::regclass), 'RLS on plan_match_requests');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename in ('saved_plans', 'plan_match_requests')), 0, 'no policies');

set local role anon;
select throws_ok($$select * from public.saved_plans$$, '42501', null, 'anon select saved_plans');
select throws_ok($$delete from public.saved_plans$$, '42501', null, 'anon delete saved_plans');
select throws_ok($$select * from public.plan_match_requests$$, '42501', null, 'anon select requests');
select throws_ok($$select public.redeem_plan_save(repeat('a', 64), 'f2f2f2f2-0000-0000-0000-000000000001')$$, '42501', null, 'anon redeem');
select throws_ok($$select public.plan_snapshot_pending('f2f2f2f2-1111-0000-0000-000000000001')$$, '42501', null, 'anon pending');
select throws_ok($$select public.record_plan_matches('f2f2f2f2-1111-0000-0000-000000000001', 'catalogue', array['x'], null)$$, '42501', null, 'anon record');
select throws_ok($$select public.begin_plan_match_request('f2f2f2f2-0000-0000-0000-000000000001')$$, '42501', null, 'anon begin request');
select throws_ok($$select public.plan_match_ids_ok(array['x'])$$, '42501', null, 'anon ids_ok');
reset role;
set local role authenticated;
select throws_ok($$select * from public.saved_plans$$, '42501', null, 'authenticated select saved_plans');
select throws_ok($$delete from public.saved_plans$$, '42501', null, 'authenticated delete saved_plans');
select throws_ok($$select * from public.plan_match_requests$$, '42501', null, 'authenticated select requests');
select throws_ok($$select public.redeem_plan_save(repeat('a', 64), 'f2f2f2f2-0000-0000-0000-000000000001')$$, '42501', null, 'authenticated redeem');
select throws_ok($$select public.plan_snapshot_pending('f2f2f2f2-1111-0000-0000-000000000001')$$, '42501', null, 'authenticated pending');
select throws_ok($$select public.record_plan_matches('f2f2f2f2-1111-0000-0000-000000000001', 'catalogue', array['x'], null)$$, '42501', null, 'authenticated record');
select throws_ok($$select public.begin_plan_match_request('f2f2f2f2-0000-0000-0000-000000000001')$$, '42501', null, 'authenticated begin request');
select throws_ok($$select public.plan_match_ids_ok(array['x'])$$, '42501', null, 'authenticated ids_ok');
reset role;
select ok(has_function_privilege('service_role', 'public.redeem_plan_save(text, uuid)', 'execute'), 'service_role redeem');
select ok(has_function_privilege('service_role', 'public.plan_snapshot_pending(uuid)', 'execute'), 'service_role pending');
select ok(has_function_privilege('service_role', 'public.record_plan_matches(uuid, text, text[], text[])', 'execute'), 'service_role record');
select ok(has_function_privilege('service_role', 'public.begin_plan_match_request(uuid)', 'execute'), 'service_role begin request');

-- Save codes
select is(public.begin_plan_save('f2f2f2f2-2222-0000-0000-0000000000a1', repeat('1', 64)), 'ok', 'code for S1');
select results_eq($$select * from public.redeem_plan_save(repeat('1', 64), 'f2f2f2f2-0000-0000-0000-000000000001')$$,
  $$values ('saved'::text, 'f2f2f2f2-1111-0000-0000-000000000001'::uuid)$$, 'save, signed in');
select is((select count(*)::int from public.saved_plans where participant_id = 'f2f2f2f2-2222-0000-0000-0000000000a1'
  and user_id = 'f2f2f2f2-0000-0000-0000-000000000001' and occasion = 'date' and time_block = 'dinner'
  and time_start = 1080 and time_end = 1260 and plan_day = current_date + 2 and group_size = 2 and match_ids is null), 1, 'one row with the setup copied');
select is((select count(*)::int from public.plan_handoffs where code_hash = repeat('1', 64)), 0, 'the code row is gone');
select results_eq($$select * from public.redeem_plan_save(repeat('1', 64), 'f2f2f2f2-0000-0000-0000-000000000001')$$,
  $$values ('invalid'::text, null::uuid)$$, 'replay is refused');
select is((select count(*)::int from public.saved_plans where user_id = 'f2f2f2f2-0000-0000-0000-000000000001'), 1, 'still one row');

do $$ begin perform public.begin_plan_save('f2f2f2f2-2222-0000-0000-0000000000a2', repeat('2', 64)); end $$;
update public.plan_handoffs set created_at = now() - interval '9 minutes 59 seconds' where code_hash = repeat('2', 64);
select results_eq($$select * from public.redeem_plan_save(repeat('2', 64), 'f2f2f2f2-0000-0000-0000-000000000001')$$,
  $$values ('saved'::text, 'f2f2f2f2-1111-0000-0000-000000000001'::uuid)$$, 'just inside ten minutes');
delete from public.saved_plans where participant_id = 'f2f2f2f2-2222-0000-0000-0000000000a2';
do $$ begin perform public.begin_plan_save('f2f2f2f2-2222-0000-0000-0000000000a2', repeat('3', 64)); end $$;
update public.plan_handoffs set created_at = now() - interval '10 minutes 1 second' where code_hash = repeat('3', 64);
select results_eq($$select * from public.redeem_plan_save(repeat('3', 64), 'f2f2f2f2-0000-0000-0000-000000000001')$$,
  $$values ('invalid'::text, null::uuid)$$, 'just outside ten minutes');
select is((select count(*)::int from public.saved_plans where participant_id = 'f2f2f2f2-2222-0000-0000-0000000000a2'), 0, 'no row for S2');

do $$ begin perform public.begin_plan_save('f2f2f2f2-2222-0000-0000-0000000000a1', repeat('4', 64)); end $$;
select results_eq($$select * from public.redeem_plan_save(repeat('4', 64), 'f2f2f2f2-0000-0000-0000-000000000001')$$,
  $$values ('already'::text, 'f2f2f2f2-1111-0000-0000-000000000001'::uuid)$$, 'already in this account');
select is((select count(*)::int from public.saved_plans where user_id = 'f2f2f2f2-0000-0000-0000-000000000001'), 1, 'still one row after already');

do $$ begin perform public.begin_plan_save('f2f2f2f2-2222-0000-0000-0000000000a1', repeat('5', 64)); end $$;
select results_eq($$select * from public.redeem_plan_save(repeat('5', 64), 'f2f2f2f2-0000-0000-0000-000000000002')$$,
  $$values ('invalid'::text, null::uuid)$$, 'another account cannot take the seat');
select is((select user_id from public.saved_plans where participant_id = 'f2f2f2f2-2222-0000-0000-0000000000a1'), 'f2f2f2f2-0000-0000-0000-000000000001'::uuid, 'row still belongs to A');
select is((select count(*)::int from public.saved_plans where user_id = 'f2f2f2f2-0000-0000-0000-000000000002'), 0, 'B has no rows');

do $$ begin perform public.begin_plan_save('f2f2f2f2-2222-0000-0000-0000000000a3', repeat('6', 64)); end $$;
select results_eq($$select * from public.redeem_plan_save(repeat('6', 64), 'f2f2f2f2-0000-0000-0000-000000000001')$$,
  $$values ('invalid'::text, null::uuid)$$, 'an ended session saves nothing');
select throws_ok($$select * from public.redeem_plan_save('nope', 'f2f2f2f2-0000-0000-0000-000000000001')$$, '22023', null, 'bad hash raises');

-- Snapshot
select is(public.plan_snapshot_pending('f2f2f2f2-1111-0000-0000-000000000001'), true, 'pending');
select is(public.record_plan_matches('f2f2f2f2-1111-0000-0000-000000000001', 'catalogue',
  array['11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222'], null), 1, 'recorded once');
select is(public.plan_snapshot_pending('f2f2f2f2-1111-0000-0000-000000000001'), false, 'no longer pending');
select is(public.record_plan_matches('f2f2f2f2-1111-0000-0000-000000000001', 'catalogue',
  array['33333333-3333-3333-3333-333333333333'], null), 0, 'second record changes nothing');
select is((select match_ids from public.saved_plans where participant_id = 'f2f2f2f2-2222-0000-0000-0000000000a1'),
  array['11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222'], 'first ids remain in order');

-- Shape of a places snapshot
do $$ begin perform public.begin_plan_save('f2f2f2f2-2222-0000-0000-0000000000a4', repeat('7', 64)); end $$;
select public.redeem_plan_save(repeat('7', 64), 'f2f2f2f2-0000-0000-0000-000000000002');
select throws_ok($$select public.record_plan_matches('f2f2f2f2-1111-0000-0000-000000000003', 'places', array['ChIJa','ChIJb'], array['bar'])$$, '23514', null, 'kinds length mismatch');
select throws_ok($$select public.record_plan_matches('f2f2f2f2-1111-0000-0000-000000000003', 'catalogue', array['ChIJa'], array['bar'])$$, '23514', null, 'catalogue with kinds');
select throws_ok($$select public.record_plan_matches('f2f2f2f2-1111-0000-0000-000000000003', 'places', array['ChIJ a'], array['bar'])$$, '23514', null, 'id with a space');
select throws_ok($$select public.record_plan_matches('f2f2f2f2-1111-0000-0000-000000000003', 'places', array_fill('a'::text, array[31]), array_fill('bar'::text, array[31]))$$, '23514', null, '31 ids');
select is(public.record_plan_matches('f2f2f2f2-1111-0000-0000-000000000003', 'places', array['ChIJa','ChIJb'], array['bar','park']), 1, 'places snapshot accepted');
update public.saved_plans set match_source = 'catalogue', match_ids = '{}', match_kinds = null where participant_id = 'f2f2f2f2-2222-0000-0000-0000000000a4';
select is((select cardinality(match_ids) from public.saved_plans where participant_id = 'f2f2f2f2-2222-0000-0000-0000000000a4'), 0, 'empty catalogue snapshot accepted');

-- Match requests
select is((select count(*)::int from generate_series(1, 20) g where public.begin_plan_match_request('f2f2f2f2-0000-0000-0000-000000000001')), 20, 'twenty are allowed');
select is(public.begin_plan_match_request('f2f2f2f2-0000-0000-0000-000000000001'), false, 'the 21st is refused');
select is(public.begin_plan_match_request('f2f2f2f2-0000-0000-0000-000000000002'), true, 'B is separate');
update public.plan_match_requests set created_at = now() - interval '61 minutes' where user_id = 'f2f2f2f2-0000-0000-0000-000000000001';
select is(public.begin_plan_match_request('f2f2f2f2-0000-0000-0000-000000000001'), true, 'old requests stop counting');

-- Purge
update public.plan_match_requests set created_at = now() - interval '61 minutes' where user_id = 'f2f2f2f2-0000-0000-0000-000000000001' and id = (select min(id) from public.plan_match_requests where user_id = 'f2f2f2f2-0000-0000-0000-000000000001');
select public.purge_plan_handoffs();
select is((select count(*)::int from public.plan_match_requests where user_id = 'f2f2f2f2-0000-0000-0000-000000000001' and created_at <= now() - interval '1 hour'), 0, 'old requests purged');
select is((select count(*)::int from public.plan_match_requests where user_id = 'f2f2f2f2-0000-0000-0000-000000000002'), 1, 'recent request stays');

-- Session deletion keeps the plan
delete from public.sessions where id = 'f2f2f2f2-1111-0000-0000-000000000001';
select is((select participant_id from public.saved_plans where user_id = 'f2f2f2f2-0000-0000-0000-000000000001' and occasion = 'date'), null, 'participant link nulled');
select is((select match_ids from public.saved_plans where user_id = 'f2f2f2f2-0000-0000-0000-000000000001' and occasion = 'date'),
  array['11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222'], 'snapshot unchanged');
select public.purge_plan_handoffs();
select is((select count(*)::int from public.saved_plans where user_id = 'f2f2f2f2-0000-0000-0000-000000000001'), 1, 'purge keeps the plan');

-- Account deletion
select is((select count(*)::int from public.participants where session_id in ('f2f2f2f2-1111-0000-0000-000000000002', 'f2f2f2f2-1111-0000-0000-000000000003')), 2, 'other participants before');
delete from auth.users where id = 'f2f2f2f2-0000-0000-0000-000000000001';
select is((select count(*)::int from public.saved_plans where user_id = 'f2f2f2f2-0000-0000-0000-000000000001')
  + (select count(*)::int from public.plan_match_requests where user_id = 'f2f2f2f2-0000-0000-0000-000000000001'), 0, 'A plans and requests gone');
select is((select count(*)::int from public.participants where session_id in ('f2f2f2f2-1111-0000-0000-000000000002', 'f2f2f2f2-1111-0000-0000-000000000003')), 2, 'other participants unchanged');
select is((select count(*)::int from public.saved_plans where user_id = 'f2f2f2f2-0000-0000-0000-000000000002'), 1, 'B rows unchanged');

select * from finish();
rollback;
