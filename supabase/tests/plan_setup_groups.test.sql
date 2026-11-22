-- plan-setup groups schema: group_size, capacity trigger, one creator. Own fixture ids.
begin;
create extension if not exists pgtap with schema extensions;

select plan(21);

insert into public.sessions (id, code, deck) values
  ('d6d6d6d6-0000-0000-0000-000000000001', 'GroupSize0001', null);

-- 1
select is((select group_size from public.sessions where id = 'd6d6d6d6-0000-0000-0000-000000000001'), 2::smallint,
  'existing and default rows are pairs (R35)');

-- 2
select throws_ok($$insert into public.sessions (id, code, deck, group_size) values
  ('d6d6d6d6-0000-0000-0000-000000000010', 'GroupSize0010', null, 0)$$, '23514', null, 'group_size 0 rejected');
select throws_ok($$insert into public.sessions (id, code, deck, group_size) values
  ('d6d6d6d6-0000-0000-0000-000000000011', 'GroupSize0011', null, 7)$$, '23514', null, 'group_size 7 rejected');
select lives_ok($$insert into public.sessions (id, code, deck, group_size) values
  ('d6d6d6d6-0000-0000-0000-000000000012', 'GroupSize0012', null, 1)$$, 'group_size 1 inserts');
select lives_ok($$insert into public.sessions (id, code, deck, group_size) values
  ('d6d6d6d6-0000-0000-0000-000000000013', 'GroupSize0013', null, 6)$$, 'group_size 6 inserts');

-- 3 AT14
insert into public.sessions (id, code, deck, group_size) values
  ('d6d6d6d6-0000-0000-0000-000000000004', 'GroupSize0004', null, 4);
select lives_ok($$insert into public.participants (session_id, role, token_hash) values
  ('d6d6d6d6-0000-0000-0000-000000000004', 'creator', repeat('1', 64)),
  ('d6d6d6d6-0000-0000-0000-000000000004', 'guest', repeat('2', 64)),
  ('d6d6d6d6-0000-0000-0000-000000000004', 'guest', repeat('3', 64)),
  ('d6d6d6d6-0000-0000-0000-000000000004', 'guest', repeat('4', 64))$$, 'AT14: a group of 4 takes 4');
select throws_ok($$insert into public.participants (session_id, role, token_hash) values
  ('d6d6d6d6-0000-0000-0000-000000000004', 'guest', repeat('5', 64))$$, '23514', 'session_full', 'AT14: a 5th is refused');
select is((select count(*)::int from public.participants where session_id = 'd6d6d6d6-0000-0000-0000-000000000004'), 4, 'AT14: count is 4');

-- 4 AT15
select throws_ok($$insert into public.participants (session_id, role, token_hash) values
  ('d6d6d6d6-0000-0000-0000-000000000004', 'guest', repeat('6', 64))$$, '23514', 'session_full', 'AT15: racer one refused');
select throws_ok($$insert into public.participants (session_id, role, token_hash) values
  ('d6d6d6d6-0000-0000-0000-000000000004', 'guest', repeat('7', 64))$$, '23514', 'session_full', 'AT15: racer two refused');
select is((select count(*)::int from public.participants where session_id = 'd6d6d6d6-0000-0000-0000-000000000004'), 4, 'AT15: count stays 4');

-- 5 AT17
insert into public.participants (session_id, role, token_hash) values
  ('d6d6d6d6-0000-0000-0000-000000000012', 'creator', repeat('8', 64));
select throws_ok($$insert into public.participants (session_id, role, token_hash) values
  ('d6d6d6d6-0000-0000-0000-000000000012', 'guest', repeat('9', 64))$$, '23514', 'session_full', 'AT17: solo is full at create');

-- 6-7
insert into public.sessions (id, code, deck, group_size) values
  ('d6d6d6d6-0000-0000-0000-000000000003', 'GroupSize0003', null, 3);
insert into public.participants (session_id, role, token_hash) values
  ('d6d6d6d6-0000-0000-0000-000000000003', 'creator', repeat('a', 64));
select throws_ok($$insert into public.participants (session_id, role, token_hash) values
  ('d6d6d6d6-0000-0000-0000-000000000003', 'creator', repeat('b', 64))$$, '23505', null, 'one creator per session');
select lives_ok($$insert into public.participants (session_id, role, token_hash) values
  ('d6d6d6d6-0000-0000-0000-000000000003', 'guest', repeat('c', 64)),
  ('d6d6d6d6-0000-0000-0000-000000000003', 'guest', repeat('d', 64))$$, 'several guests allowed');

-- 8 AT12
select throws_ok($$update public.sessions set group_size = 6 where id = 'd6d6d6d6-0000-0000-0000-000000000004'$$,
  '23514', null, 'AT12: group size can''t change');
insert into public.sessions (id, code, deck, occasion) values
  ('d6d6d6d6-0000-0000-0000-000000000005', 'GroupSize0005', null, 'family');
select throws_ok($$update public.sessions set occasion = 'date' where id = 'd6d6d6d6-0000-0000-0000-000000000005'$$,
  '23514', null, 'AT12: occasion still immutable');

-- 9 AT47
insert into public.sessions (id, code, deck, chip_set, area_text, area_place_id, pool_status, group_size) values
  ('d6d6d6d6-0000-0000-0000-000000000006', 'GroupSize0006', null, 'places', 'Pune', 'ChIJpune', 'pending', 4);
insert into public.participants (id, session_id, role, token_hash) values
  ('d6d6d6d6-0000-0000-0001-000000000001', 'd6d6d6d6-0000-0000-0000-000000000006', 'creator', repeat('e', 64)),
  ('d6d6d6d6-0000-0000-0001-000000000002', 'd6d6d6d6-0000-0000-0000-000000000006', 'guest', repeat('f', 64)),
  ('d6d6d6d6-0000-0000-0001-000000000003', 'd6d6d6d6-0000-0000-0000-000000000006', 'guest', repeat('0', 64)),
  ('d6d6d6d6-0000-0000-0001-000000000004', 'd6d6d6d6-0000-0000-0000-000000000006', 'guest', repeat('e', 63) || 'd');
insert into public.picks (participant_id, categories) select id, array['eat','drinks','coffee']
  from public.participants where session_id = 'd6d6d6d6-0000-0000-0000-000000000006';
select public.fill_pick(id, '{}'::uuid[], 'text ' || right(id::text, 1), 'query ' || right(id::text, 1))
  from public.participants where session_id = 'd6d6d6d6-0000-0000-0000-000000000006';
select is(public.decide_pool_fallback('d6d6d6d6-0000-0000-0000-000000000006'), true, 'AT47: fallback decided');
select is((select count(*)::int from public.picks k join public.participants p on p.id = k.participant_id
  where p.session_id = 'd6d6d6d6-0000-0000-0000-000000000006' and (k.free_text is not null or k.place_query is not null)),
  0, 'AT47: all four texts erased');

-- 10 AT53
insert into public.sessions (id, code, deck, chip_set, area_text, area_place_id, pool_status, group_size, created_at, expires_at) values
  ('d6d6d6d6-0000-0000-0000-000000000007', 'GroupSize0007', null, 'places', 'Pune', 'ChIJpune', 'pending', 3,
    now() - interval '7 days 1 minute', now() - interval '1 minute');
insert into public.participants (id, session_id, role, token_hash) values
  ('d6d6d6d6-0000-0000-0002-000000000001', 'd6d6d6d6-0000-0000-0000-000000000007', 'creator', repeat('1', 63) || '2'),
  ('d6d6d6d6-0000-0000-0002-000000000002', 'd6d6d6d6-0000-0000-0000-000000000007', 'guest', repeat('1', 63) || '3');
insert into public.picks (participant_id, categories, free_text, place_query)
  select id, array['eat','drinks','coffee'], 'unfilled text', 'unfilled q'
  from public.participants where session_id = 'd6d6d6d6-0000-0000-0000-000000000007';
select cmp_ok(public.erase_expired_pick_texts(), '>=', 2, 'AT53: cleanup erased the unfilled group''s texts');
select is((select count(*)::int from public.picks k join public.participants p on p.id = k.participant_id
  where p.session_id = 'd6d6d6d6-0000-0000-0000-000000000007' and (k.free_text is not null or k.place_query is not null)),
  0, 'AT53: both texts are null');

-- 11
select ok(not has_function_privilege('anon', 'public.participants_capacity()', 'execute'),
  'trigger function not executable by anon');

select * from finish();
rollback;
