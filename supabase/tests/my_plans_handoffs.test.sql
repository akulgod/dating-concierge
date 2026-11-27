-- Plan hand-off codes and the per-seat tap limit. Own fixture ids.
begin;
create extension if not exists pgtap with schema extensions;

select plan(39);

insert into public.sessions (id, code, deck, group_size) values
  ('e1e1e1e1-0000-0000-0000-000000000001', 'Handoff00001', null, 2);
insert into public.participants (id, session_id, role, token_hash) values
  ('e1e1e1e1-0000-0000-0000-0000000000a1', 'e1e1e1e1-0000-0000-0000-000000000001', 'creator', repeat('a', 64)),
  ('e1e1e1e1-0000-0000-0000-0000000000a2', 'e1e1e1e1-0000-0000-0000-000000000001', 'guest', repeat('b', 64));

-- Access
select has_table('public', 'plan_handoffs', 'plan_handoffs exists');
select has_table('public', 'plan_handoff_taps', 'plan_handoff_taps exists');
select ok((select relrowsecurity from pg_class where oid = 'public.plan_handoffs'::regclass), 'RLS on plan_handoffs');
select ok((select relrowsecurity from pg_class where oid = 'public.plan_handoff_taps'::regclass), 'RLS on plan_handoff_taps');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename in ('plan_handoffs', 'plan_handoff_taps')), 0, 'no policies');

set local role anon;
select throws_ok($$select * from public.plan_handoffs$$, '42501', null, 'anon cannot select codes');
select throws_ok($$insert into public.plan_handoffs (code_hash, kind, participant_id) values (repeat('a', 64), 'save', 'e1e1e1e1-0000-0000-0000-0000000000a1')$$, '42501', null, 'anon cannot insert codes');
select throws_ok($$delete from public.plan_handoffs$$, '42501', null, 'anon cannot delete codes');
select throws_ok($$select * from public.plan_handoff_taps$$, '42501', null, 'anon cannot select taps');
select throws_ok($$insert into public.plan_handoff_taps (participant_id, kind) values ('e1e1e1e1-0000-0000-0000-0000000000a1', 'save')$$, '42501', null, 'anon cannot insert taps');
select throws_ok($$delete from public.plan_handoff_taps$$, '42501', null, 'anon cannot delete taps');
select throws_ok($$select public.begin_plan_save('e1e1e1e1-0000-0000-0000-0000000000a1', repeat('a', 64))$$, '42501', null, 'anon cannot begin a save');
select throws_ok($$select public.purge_plan_handoffs()$$, '42501', null, 'anon cannot purge');
reset role;
set local role authenticated;
select throws_ok($$select * from public.plan_handoffs$$, '42501', null, 'authenticated cannot select codes');
select throws_ok($$insert into public.plan_handoffs (code_hash, kind, participant_id) values (repeat('a', 64), 'save', 'e1e1e1e1-0000-0000-0000-0000000000a1')$$, '42501', null, 'authenticated cannot insert codes');
select throws_ok($$delete from public.plan_handoffs$$, '42501', null, 'authenticated cannot delete codes');
select throws_ok($$select * from public.plan_handoff_taps$$, '42501', null, 'authenticated cannot select taps');
select throws_ok($$insert into public.plan_handoff_taps (participant_id, kind) values ('e1e1e1e1-0000-0000-0000-0000000000a1', 'save')$$, '42501', null, 'authenticated cannot insert taps');
select throws_ok($$delete from public.plan_handoff_taps$$, '42501', null, 'authenticated cannot delete taps');
select throws_ok($$select public.begin_plan_save('e1e1e1e1-0000-0000-0000-0000000000a1', repeat('a', 64))$$, '42501', null, 'authenticated cannot begin a save');
select throws_ok($$select public.purge_plan_handoffs()$$, '42501', null, 'authenticated cannot purge');
reset role;
select ok(has_function_privilege('service_role', 'public.begin_plan_save(uuid, text)', 'execute'), 'service_role can begin a save');
select ok(has_function_privilege('service_role', 'public.purge_plan_handoffs()', 'execute'), 'service_role can purge');

-- A save tap creates one code
select is(public.begin_plan_save('e1e1e1e1-0000-0000-0000-0000000000a1', repeat('1', 64)), 'ok', 'a save tap is ok');
select is((select count(*)::int from public.plan_handoffs where code_hash = repeat('1', 64) and kind = 'save'
  and participant_id = 'e1e1e1e1-0000-0000-0000-0000000000a1'), 1, 'one code row');
select is((select count(*)::int from public.plan_handoff_taps where participant_id = 'e1e1e1e1-0000-0000-0000-0000000000a1'), 1, 'one tap row');

-- Ten an hour, then limited
select is((select count(*)::int from generate_series(2, 10) g
  where public.begin_plan_save('e1e1e1e1-0000-0000-0000-0000000000a1', lpad(to_hex(g), 64, '0')) = 'ok'), 9, 'nine more are ok');
select is(public.begin_plan_save('e1e1e1e1-0000-0000-0000-0000000000a1', repeat('2', 64)), 'limited', 'the 11th is limited');
select is((select count(*)::int from public.plan_handoffs where participant_id = 'e1e1e1e1-0000-0000-0000-0000000000a1'), 10, 'still 10 codes');
select is((select count(*)::int from public.plan_handoff_taps where participant_id = 'e1e1e1e1-0000-0000-0000-0000000000a1'), 10, 'still 10 taps');

-- Per seat
select is(public.begin_plan_save('e1e1e1e1-0000-0000-0000-0000000000a2', repeat('3', 64)), 'ok', 'the limit is per seat');

-- Old taps don't count
update public.plan_handoff_taps set created_at = now() - interval '61 minutes' where participant_id = 'e1e1e1e1-0000-0000-0000-0000000000a1';
select is(public.begin_plan_save('e1e1e1e1-0000-0000-0000-0000000000a1', repeat('4', 64)), 'ok', 'taps older than an hour do not count');

-- Bad input
select throws_ok($$select public.begin_plan_save(null, repeat('5', 64))$$, '22023', null, 'null participant refused');
select throws_ok($$select public.begin_plan_save('e1e1e1e1-0000-0000-0000-0000000000ff', repeat('5', 64))$$, '22023', null, 'unknown participant refused');
select throws_ok($$select public.begin_plan_save('e1e1e1e1-0000-0000-0000-0000000000a1', 'xyz')$$, '22023', null, 'bad hash refused');
select throws_ok($$select public.begin_plan_save('e1e1e1e1-0000-0000-0000-0000000000a2', repeat('3', 64))$$, '23505', null, 'a reused code hash is refused');

-- Purge
delete from public.plan_handoffs where participant_id in ('e1e1e1e1-0000-0000-0000-0000000000a1', 'e1e1e1e1-0000-0000-0000-0000000000a2');
delete from public.plan_handoff_taps where participant_id in ('e1e1e1e1-0000-0000-0000-0000000000a1', 'e1e1e1e1-0000-0000-0000-0000000000a2');
insert into public.plan_handoffs (code_hash, kind, participant_id, created_at) values
  (repeat('6', 64), 'save', 'e1e1e1e1-0000-0000-0000-0000000000a1', now() - interval '10 minutes 1 second'),
  (repeat('7', 64), 'save', 'e1e1e1e1-0000-0000-0000-0000000000a1', now() - interval '9 minutes'),
  (repeat('8', 64), 'move', 'e1e1e1e1-0000-0000-0000-0000000000a1', now() - interval '61 seconds'),
  (repeat('9', 64), 'move', 'e1e1e1e1-0000-0000-0000-0000000000a1', now() - interval '30 seconds');
insert into public.plan_handoff_taps (participant_id, kind, created_at)
  values ('e1e1e1e1-0000-0000-0000-0000000000a1', 'save', now() - interval '61 minutes');
select cmp_ok(public.purge_plan_handoffs(), '>=', 3, 'purge removes two old codes and one old tap');
select is((select array_agg(code_hash order by code_hash) from public.plan_handoffs
  where participant_id = 'e1e1e1e1-0000-0000-0000-0000000000a1'), array[repeat('7', 64), repeat('9', 64)], 'the two recent codes remain');

-- Cascade
insert into public.plan_handoff_taps (participant_id, kind) values ('e1e1e1e1-0000-0000-0000-0000000000a1', 'save');
delete from public.sessions where id = 'e1e1e1e1-0000-0000-0000-000000000001';
select is((select count(*)::int from public.plan_handoffs where participant_id in ('e1e1e1e1-0000-0000-0000-0000000000a1', 'e1e1e1e1-0000-0000-0000-0000000000a2'))
  + (select count(*)::int from public.plan_handoff_taps where participant_id in ('e1e1e1e1-0000-0000-0000-0000000000a1', 'e1e1e1e1-0000-0000-0000-0000000000a2')),
  0, 'no codes or taps remain after the session is deleted');

select * from finish();
rollback;
