-- Seat moves: markers, move codes, the hourly limit and the redeem. Own fixture ids.
begin;
create extension if not exists pgtap with schema extensions;

select plan(58);

create function pg_temp.h(n text) returns text language sql immutable as
  $$ select encode(sha256(convert_to('code-' || n, 'UTF8')), 'hex') $$;

insert into auth.users (id, instance_id, aud, role, email, is_anonymous, is_sso_user, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select ('f3f3f3f3-0000-0000-0000-00000000000' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  'mv0' || n || '@example.invalid', false, false, '{}', '{}', now(), now()
from generate_series(1, 2) n;

insert into public.sessions (id, code, deck, group_size) values
  ('f3f3f3f3-1111-0000-0000-000000000001', 'MovePlan001', null, 4),
  ('f3f3f3f3-1111-0000-0000-000000000002', 'MovePlan002', null, 4);
insert into public.sessions (id, code, deck, group_size, created_at, expires_at) values
  ('f3f3f3f3-1111-0000-0000-000000000003', 'MovePlan003', null, 2, now() - interval '9 days', now() - interval '2 days');
insert into public.participants (id, session_id, role, token_hash, finished_at) values
  ('f3f3f3f3-2222-0000-0000-0000000000a1', 'f3f3f3f3-1111-0000-0000-000000000001', 'creator', repeat('1', 64), now());
insert into public.participants (id, session_id, role, token_hash) values
  ('f3f3f3f3-2222-0000-0000-0000000000a2', 'f3f3f3f3-1111-0000-0000-000000000001', 'guest', repeat('2', 64)),
  ('f3f3f3f3-2222-0000-0000-0000000000a3', 'f3f3f3f3-1111-0000-0000-000000000001', 'guest', repeat('3', 64)),
  ('f3f3f3f3-2222-0000-0000-0000000000b1', 'f3f3f3f3-1111-0000-0000-000000000002', 'creator', repeat('4', 64)),
  ('f3f3f3f3-2222-0000-0000-0000000000c1', 'f3f3f3f3-1111-0000-0000-000000000003', 'creator', repeat('5', 64));

insert into public.saved_plans (id, user_id, participant_id, group_size) values
  ('f3f3f3f3-3333-0000-0000-000000000001', 'f3f3f3f3-0000-0000-0000-000000000001', 'f3f3f3f3-2222-0000-0000-0000000000a2', 4),
  ('f3f3f3f3-3333-0000-0000-000000000002', 'f3f3f3f3-0000-0000-0000-000000000001', 'f3f3f3f3-2222-0000-0000-0000000000c1', 2),
  ('f3f3f3f3-3333-0000-0000-000000000003', 'f3f3f3f3-0000-0000-0000-000000000001', null, 2);

-- Shape and access
select is(array(select column_name::text from information_schema.columns where table_schema='public' and table_name='moved_tokens' order by 1),
  array['session_id','token_hash'], 'only the allowed columns on moved_tokens');
select ok((select relrowsecurity from pg_class where oid = 'public.moved_tokens'::regclass), 'RLS on moved_tokens');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'moved_tokens'), 0, 'no policies');
set local role anon;
select throws_ok($$select * from public.moved_tokens$$, '42501', null, 'anon select moved_tokens');
select throws_ok($$select public.begin_seat_move('f3f3f3f3-0000-0000-0000-000000000001', 'f3f3f3f3-3333-0000-0000-000000000001', repeat('a', 64))$$, '42501', null, 'anon begin');
select throws_ok($$select public.redeem_seat_move('f3f3f3f3-1111-0000-0000-000000000001', repeat('a', 64), null, repeat('b', 64))$$, '42501', null, 'anon redeem');
reset role;
set local role authenticated;
select throws_ok($$select * from public.moved_tokens$$, '42501', null, 'authenticated select moved_tokens');
select throws_ok($$select public.begin_seat_move('f3f3f3f3-0000-0000-0000-000000000001', 'f3f3f3f3-3333-0000-0000-000000000001', repeat('a', 64))$$, '42501', null, 'authenticated begin');
select throws_ok($$select public.redeem_seat_move('f3f3f3f3-1111-0000-0000-000000000001', repeat('a', 64), null, repeat('b', 64))$$, '42501', null, 'authenticated redeem');
reset role;
select ok(has_function_privilege('service_role', 'public.begin_seat_move(uuid, uuid, text)', 'execute'), 'service_role begin');
select ok(has_function_privilege('service_role', 'public.redeem_seat_move(uuid, text, text, text)', 'execute'), 'service_role redeem');

-- Only the holder can start a move
select results_eq($$select result, session_id, code from public.begin_seat_move('f3f3f3f3-0000-0000-0000-000000000002', 'f3f3f3f3-3333-0000-0000-000000000001', pg_temp.h('b1'))$$,
  $$values ('invalid'::text, null::uuid, null::text)$$, 'another account is refused');
select is((select count(*)::int from public.plan_handoffs where participant_id = 'f3f3f3f3-2222-0000-0000-0000000000a2'), 0, 'no code row for the refused account');
select results_eq($$select result, session_id, code from public.begin_seat_move('f3f3f3f3-0000-0000-0000-000000000001', 'f3f3f3f3-3333-0000-0000-000000000001', pg_temp.h('a1'))$$,
  $$values ('ok'::text, 'f3f3f3f3-1111-0000-0000-000000000001'::uuid, 'MovePlan001'::text)$$, 'the holder starts a move');
select is((select count(*)::int from public.plan_handoffs where participant_id = 'f3f3f3f3-2222-0000-0000-0000000000a2' and kind = 'move'), 1, 'one move code for S2');

-- Five an hour
select is((select count(*)::int from (select result from public.begin_seat_move('f3f3f3f3-0000-0000-0000-000000000001', 'f3f3f3f3-3333-0000-0000-000000000001', pg_temp.h('a2'))) x where result = 'ok'), 1, 'second ok');
select is((select count(*)::int from (select result from public.begin_seat_move('f3f3f3f3-0000-0000-0000-000000000001', 'f3f3f3f3-3333-0000-0000-000000000001', pg_temp.h('a3'))) x where result = 'ok'), 1, 'third ok');
select is((select count(*)::int from (select result from public.begin_seat_move('f3f3f3f3-0000-0000-0000-000000000001', 'f3f3f3f3-3333-0000-0000-000000000001', pg_temp.h('a4'))) x where result = 'ok'), 1, 'fourth ok');
select is((select count(*)::int from (select result from public.begin_seat_move('f3f3f3f3-0000-0000-0000-000000000001', 'f3f3f3f3-3333-0000-0000-000000000001', pg_temp.h('a5'))) x where result = 'ok'), 1, 'fifth ok');
select results_eq($$select result, session_id, code from public.begin_seat_move('f3f3f3f3-0000-0000-0000-000000000001', 'f3f3f3f3-3333-0000-0000-000000000001', pg_temp.h('a6'))$$,
  $$values ('limited'::text, null::uuid, null::text)$$, 'the sixth is limited');
select is((select count(*)::int from public.plan_handoffs where participant_id = 'f3f3f3f3-2222-0000-0000-0000000000a2' and kind = 'move'), 5, 'no code row added when limited');
update public.plan_handoff_taps set created_at = now() - interval '2 hours'
  where id = (select min(id) from public.plan_handoff_taps where participant_id = 'f3f3f3f3-2222-0000-0000-0000000000a2' and kind = 'move');
select is((select count(*)::int from (select result from public.begin_seat_move('f3f3f3f3-0000-0000-0000-000000000001', 'f3f3f3f3-3333-0000-0000-000000000001', pg_temp.h('a7'))) x where result = 'ok'), 1, 'a tap older than an hour stops counting');
delete from public.plan_handoffs where participant_id = 'f3f3f3f3-2222-0000-0000-0000000000a2';

-- Ended or detached
select results_eq($$select result, session_id, code from public.begin_seat_move('f3f3f3f3-0000-0000-0000-000000000001', 'f3f3f3f3-3333-0000-0000-000000000002', pg_temp.h('c1'))$$,
  $$values ('invalid'::text, null::uuid, null::text)$$, 'an ended session cannot start a move');
select results_eq($$select result, session_id, code from public.begin_seat_move('f3f3f3f3-0000-0000-0000-000000000001', 'f3f3f3f3-3333-0000-0000-000000000003', pg_temp.h('c2'))$$,
  $$values ('invalid'::text, null::uuid, null::text)$$, 'a plan without a seat cannot start a move');

-- Moving replaces the token and keeps the old hash
insert into public.swipes (participant_id, activity_id, liked)
  select 'f3f3f3f3-2222-0000-0000-0000000000a2', id, true from public.activities where active limit 2;
insert into public.plan_handoffs (code_hash, kind, participant_id) values (pg_temp.h('r1'), 'move', 'f3f3f3f3-2222-0000-0000-0000000000a2');
select is(public.redeem_seat_move('f3f3f3f3-1111-0000-0000-000000000001', pg_temp.h('r1'), null, repeat('9', 64)), 'moved', 'a move with no caller');
select is((select token_hash from public.participants where id = 'f3f3f3f3-2222-0000-0000-0000000000a2'), repeat('9', 64), 'the token is replaced');
select ok(exists (select 1 from public.moved_tokens where session_id = 'f3f3f3f3-1111-0000-0000-000000000001' and token_hash = repeat('2', 64)), 'the old hash is kept');
select is((select count(*)::int from public.plan_handoffs where code_hash = pg_temp.h('r1')), 0, 'the code row is gone');

-- Nothing else changes
select is((select count(*)::int from public.participants where session_id = 'f3f3f3f3-1111-0000-0000-000000000001'), 3, 'still three participants');
select is((select count(*)::int from public.participants where id in ('f3f3f3f3-2222-0000-0000-0000000000a1','f3f3f3f3-2222-0000-0000-0000000000a2','f3f3f3f3-2222-0000-0000-0000000000a3')
  and ((id::text like '%a1' and role = 'creator' and finished_at is not null) or (id::text not like '%a1' and role = 'guest' and finished_at is null))
  and round2_finished_at is null), 3, 'roles and finish marks unchanged');
select is((select count(*)::int from public.swipes where participant_id = 'f3f3f3f3-2222-0000-0000-0000000000a2'), 2, 'swipes unchanged');
select is((select group_size - (select count(*) from public.participants where session_id = s.id) from public.sessions s where id = 'f3f3f3f3-1111-0000-0000-000000000001')::int, 1, 'one open seat remains');

-- Replay
select is(public.redeem_seat_move('f3f3f3f3-1111-0000-0000-000000000001', pg_temp.h('r1'), null, repeat('c', 64)), 'invalid', 'replay is invalid');
select is((select token_hash from public.participants where id = 'f3f3f3f3-2222-0000-0000-0000000000a2'), repeat('9', 64), 'replay leaves the token');

-- Sixty seconds
insert into public.plan_handoffs (code_hash, kind, participant_id, created_at) values
  (pg_temp.h('t59'), 'move', 'f3f3f3f3-2222-0000-0000-0000000000a2', now() - interval '59 seconds'),
  (pg_temp.h('t61'), 'move', 'f3f3f3f3-2222-0000-0000-0000000000a2', now() - interval '61 seconds');
select is(public.redeem_seat_move('f3f3f3f3-1111-0000-0000-000000000001', pg_temp.h('t61'), null, repeat('d', 64)), 'invalid', 'a 61-second code is invalid');
select is((select token_hash from public.participants where id = 'f3f3f3f3-2222-0000-0000-0000000000a2'), repeat('9', 64), 'token unchanged after the stale code');
select is(public.redeem_seat_move('f3f3f3f3-1111-0000-0000-000000000001', pg_temp.h('t59'), null, repeat('a', 64)), 'moved', 'a 59-second code works');
-- S2 is now 'a...', markers 2 and 9

-- Another session
insert into public.plan_handoffs (code_hash, kind, participant_id) values (pg_temp.h('x1'), 'move', 'f3f3f3f3-2222-0000-0000-0000000000a2');
select is(public.redeem_seat_move('f3f3f3f3-1111-0000-0000-000000000002', pg_temp.h('x1'), null, repeat('e', 64)), 'invalid', 'a code is for its own session only');
select ok(exists (select 1 from public.plan_handoffs where code_hash = pg_temp.h('x1')), 'the code is still there');

-- Holder of the seat
select is(public.redeem_seat_move('f3f3f3f3-1111-0000-0000-000000000001', pg_temp.h('x1'), repeat('a', 64), repeat('e', 64)), 'same', 'the seat holder changes nothing');
select is((select token_hash from public.participants where id = 'f3f3f3f3-2222-0000-0000-0000000000a2'), repeat('a', 64), 'token unchanged for the holder');
select is((select count(*)::int from public.plan_handoffs where code_hash = pg_temp.h('x1')), 0, 'the code is used up');

-- A browser with its own seat
insert into public.plan_handoffs (code_hash, kind, participant_id) values (pg_temp.h('o1'), 'move', 'f3f3f3f3-2222-0000-0000-0000000000a2');
select is(public.redeem_seat_move('f3f3f3f3-1111-0000-0000-000000000001', pg_temp.h('o1'), repeat('3', 64), repeat('e', 64)), 'own_seat', 'another seat is kept');
select is((select array_agg(token_hash order by id) from public.participants where id in ('f3f3f3f3-2222-0000-0000-0000000000a2','f3f3f3f3-2222-0000-0000-0000000000a3')),
  array[repeat('a', 64), repeat('3', 64)], 'both tokens unchanged');
select is((select count(*)::int from public.plan_handoffs where code_hash = pg_temp.h('o1')), 0, 'own-seat code is used up');

-- A replaced secret can take the seat
update public.participants set token_hash = repeat('8', 64) where id = 'f3f3f3f3-2222-0000-0000-0000000000a3';
insert into public.moved_tokens (session_id, token_hash) values ('f3f3f3f3-1111-0000-0000-000000000001', repeat('3', 64));
insert into public.plan_handoffs (code_hash, kind, participant_id) values (pg_temp.h('m1'), 'move', 'f3f3f3f3-2222-0000-0000-0000000000a2');
select is(public.redeem_seat_move('f3f3f3f3-1111-0000-0000-000000000001', pg_temp.h('m1'), repeat('3', 64), repeat('b', 64)), 'moved', 'a replaced secret does not count as a seat');
select is((select token_hash from public.participants where id = 'f3f3f3f3-2222-0000-0000-0000000000a3'), repeat('8', 64), 'the other seat is untouched');

-- Every replaced secret is kept
select is((select array_agg(token_hash order by token_hash) from public.moved_tokens where session_id = 'f3f3f3f3-1111-0000-0000-000000000001' and token_hash in (repeat('2',64), repeat('9',64), repeat('a',64), repeat('b',64))),
  array[repeat('2',64), repeat('9',64), repeat('a',64)], 'replaced secrets are all markers, the current one is not');

-- Expired session
update public.sessions set created_at = now() - interval '9 days', expires_at = now() - interval '1 day' where id = 'f3f3f3f3-1111-0000-0000-000000000001';
insert into public.plan_handoffs (code_hash, kind, participant_id) values (pg_temp.h('e1'), 'move', 'f3f3f3f3-2222-0000-0000-0000000000a2');
select is(public.redeem_seat_move('f3f3f3f3-1111-0000-0000-000000000001', pg_temp.h('e1'), null, repeat('c', 64)), 'invalid', 'an expired session moves nothing');
select is((select token_hash from public.participants where id = 'f3f3f3f3-2222-0000-0000-0000000000a2'), repeat('b', 64), 'token unchanged after expiry');

-- Purge and deletion
select public.purge_plan_handoffs();
select is((select count(*)::int from public.moved_tokens where session_id = 'f3f3f3f3-1111-0000-0000-000000000001'), 4, 'markers survive the purge');
delete from public.sessions where id = 'f3f3f3f3-1111-0000-0000-000000000001';
select is((select count(*)::int from public.moved_tokens where session_id = 'f3f3f3f3-1111-0000-0000-000000000001')
  + (select count(*)::int from public.plan_handoffs where participant_id = 'f3f3f3f3-2222-0000-0000-0000000000a2'), 0, 'markers and codes go with the session');

-- Bad input
select throws_ok($$select public.redeem_seat_move(null, repeat('a', 64), null, repeat('b', 64))$$, '22023', null, 'null session');
select throws_ok($$select public.redeem_seat_move('f3f3f3f3-1111-0000-0000-000000000002', 'x', null, repeat('b', 64))$$, '22023', null, 'bad code hash');
select throws_ok($$select public.redeem_seat_move('f3f3f3f3-1111-0000-0000-000000000002', repeat('a', 64), 'x', repeat('b', 64))$$, '22023', null, 'bad caller hash');
select throws_ok($$select public.redeem_seat_move('f3f3f3f3-1111-0000-0000-000000000002', repeat('a', 64), null, 'x')$$, '22023', null, 'bad new hash');
select throws_ok($$select * from public.begin_seat_move(null, 'f3f3f3f3-3333-0000-0000-000000000001', repeat('a', 64))$$, '22023', null, 'null user');
select throws_ok($$select * from public.begin_seat_move('f3f3f3f3-0000-0000-0000-000000000001', 'f3f3f3f3-3333-0000-0000-000000000001', 'x')$$, '22023', null, 'bad begin hash');

select * from finish();
rollback;
