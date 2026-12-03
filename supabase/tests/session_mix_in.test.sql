-- sessions.mix_in: shape check, solo only, erase-only, erased with the deck or the pool decision.
begin;
create extension if not exists pgtap with schema extensions;

select plan(49);

select set_config('t.cards8', '[
  {"position":1,"place_id":"ChIJp1","kind":"restaurant"},
  {"position":2,"place_id":"ChIJp2","kind":"bar"},
  {"position":3,"place_id":"ChIJp3","kind":"cafe"},
  {"position":4,"place_id":"ChIJp4","kind":"bowling_alley"},
  {"position":5,"place_id":"ChIJp5","kind":"arcade"},
  {"position":6,"place_id":"ChIJp6","kind":"escape_room"},
  {"position":7,"place_id":"ChIJp7","kind":"park"},
  {"position":8,"place_id":"ChIJp8","kind":"museum"}]', true);

-- Fixtures: 1 curated with sets, 2 pending pool with sets, 3 pool for decide_built, 4 for fallback, 5 no sets, 6 erase-only
insert into public.sessions (id, code, deck, group_size, mix_in, chip_set, pool_status, area_text, area_place_id) values
  ('c1c1c1c1-0000-0000-0000-000000000001', 'MixInTest0001', null, 1, '[["eat"]]', 'places', null, null, null),
  ('c1c1c1c1-0000-0000-0000-000000000002', 'MixInTest0002', null, 1, '[["eat"]]', 'places', 'pending', 'Pune', 'ChIJpune'),
  ('c1c1c1c1-0000-0000-0000-000000000003', 'MixInTest0003', null, 1, '[["eat"],["parks"]]', 'places', 'pending', 'Pune', 'ChIJpune'),
  ('c1c1c1c1-0000-0000-0000-000000000004', 'MixInTest0004', null, 1, '[["eat"]]', 'places', 'pending', 'Pune', 'ChIJpune'),
  ('c1c1c1c1-0000-0000-0000-000000000005', 'MixInTest0005', null, 1, null, 'places', null, null, null),
  ('c1c1c1c1-0000-0000-0000-000000000006', 'MixInTest0006', null, 1, '[["eat"]]', 'places', null, null, null);
insert into public.participants (id, session_id, role, token_hash) values
  ('d1d1d1d1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-000000000001', 'creator', repeat('a', 64)),
  ('d1d1d1d1-0000-0000-0000-000000000002', 'c1c1c1c1-0000-0000-0000-000000000002', 'creator', repeat('b', 64)),
  ('d1d1d1d1-0000-0000-0000-000000000003', 'c1c1c1c1-0000-0000-0000-000000000003', 'creator', repeat('c', 64)),
  ('d1d1d1d1-0000-0000-0000-000000000004', 'c1c1c1c1-0000-0000-0000-000000000004', 'creator', repeat('d', 64)),
  ('d1d1d1d1-0000-0000-0000-000000000005', 'c1c1c1c1-0000-0000-0000-000000000005', 'creator', repeat('e', 64));
insert into public.picks (participant_id, categories) values
  ('d1d1d1d1-0000-0000-0000-000000000001', array['eat','drinks','coffee']),
  ('d1d1d1d1-0000-0000-0000-000000000002', array['eat','drinks','coffee']),
  ('d1d1d1d1-0000-0000-0000-000000000005', array['eat','drinks','coffee']);
insert into public.picks (participant_id, categories, free_text, place_query) values
  ('d1d1d1d1-0000-0000-0000-000000000003', array['eat','drinks','coffee'], 'sushi', 'sushi'),
  ('d1d1d1d1-0000-0000-0000-000000000004', array['eat','drinks','coffee'], 'pizza', 'pizza');

select has_column('public','sessions','mix_in','mix_in column');
select col_type_is('public','sessions','mix_in','jsonb','mix_in is jsonb');
select is((select count(*)::int from pg_constraint where conname='sessions_mix_in_ok'),1,'constraint exists');
select is(public.mix_in_ok('[["eat"]]'::jsonb), true, 'ok: ' || left('[["eat"]]', 40));
select is(public.mix_in_ok('[["eat","games"],["parks"]]'::jsonb), true, 'ok: ' || left('[["eat","games"],["parks"]]', 40));
select is(public.mix_in_ok('[["a","b","c","d","e","f"],["a","b","c","d","e","f"],["a","b","c","d","e","f"],["a","b","c","d","e","f"],["a","b","c","d","e","f"]]'::jsonb), true, 'ok: ' || left('[["a","b","c","d","e","f"],["a","b","c","d","e","f"],["a","b","c","d","e","f"],["a","b","c","d","e","f"],["a","b","c","d","e","f"]]', 40));
select is(public.mix_in_ok('null'::jsonb), false, 'not ok: ' || left('null', 40));
select is(public.mix_in_ok('{}'::jsonb), false, 'not ok: ' || left('{}', 40));
select is(public.mix_in_ok('"eat"'::jsonb), false, 'not ok: ' || left('"eat"', 40));
select is(public.mix_in_ok('[]'::jsonb), false, 'not ok: ' || left('[]', 40));
select is(public.mix_in_ok('[["a"],["a"],["a"],["a"],["a"],["a"]]'::jsonb), false, 'not ok: ' || left('[["a"],["a"],["a"],["a"],["a"],["a"]]', 40));
select is(public.mix_in_ok('[[]]'::jsonb), false, 'not ok: ' || left('[[]]', 40));
select is(public.mix_in_ok('[["eat","eat"]]'::jsonb), false, 'not ok: ' || left('[["eat","eat"]]', 40));
select is(public.mix_in_ok('[["a","b","c","d","e","f","g"]]'::jsonb), false, 'not ok: ' || left('[["a","b","c","d","e","f","g"]]', 40));
select is(public.mix_in_ok('[[1]]'::jsonb), false, 'not ok: ' || left('[[1]]', 40));
select is(public.mix_in_ok('[["Eat"]]'::jsonb), false, 'not ok: ' || left('[["Eat"]]', 40));
select is(public.mix_in_ok('[["food-drink"]]'::jsonb), false, 'not ok: ' || left('[["food-drink"]]', 40));
select is(public.mix_in_ok('["eat"]'::jsonb), false, 'not ok: ' || left('["eat"]', 40));
select is(public.mix_in_ok('[[["eat"]]]'::jsonb), false, 'not ok: ' || left('[[["eat"]]]', 40));

-- Insert rules
select throws_ok($$insert into public.sessions (id, code, deck, group_size, mix_in) values
  ('c1c1c1c1-0000-0000-0000-0000000000a1', 'MixInTestA001', null, 2, '[["eat"]]')$$, '23514', null, 'size 2 with sets refused');
select throws_ok($$insert into public.sessions (id, code, deck, group_size, mix_in) values
  ('c1c1c1c1-0000-0000-0000-0000000000a2', 'MixInTestA002', null, 1, '[["eat","eat"]]')$$, '23514', null, 'duplicate in set refused');
select lives_ok($$insert into public.sessions (id, code, deck, group_size, mix_in) values
  ('c1c1c1c1-0000-0000-0000-0000000000a3', 'MixInTestA003', null, 3, null)$$, 'size 3 with null lives');
select lives_ok($$insert into public.sessions (id, code, deck, group_size, mix_in) values
  ('c1c1c1c1-0000-0000-0000-0000000000a4', 'MixInTestA004', null, 1, '[["eat"]]')$$, 'size 1 with sets lives');

-- Erase only
select throws_ok($$update public.sessions set mix_in = '[["parks"]]' where id = 'c1c1c1c1-0000-0000-0000-000000000006'$$,
  '23514', 'mix-ins can only be erased', 'cannot change sets');
select lives_ok($$update public.sessions set expires_at = expires_at + interval '1 hour' where id = 'c1c1c1c1-0000-0000-0000-000000000006'$$,
  'other column update lives');
select is((select mix_in from public.sessions where id = 'c1c1c1c1-0000-0000-0000-000000000006'), '[["eat"]]'::jsonb,
  'other column update leaves sets');
select lives_ok($$update public.sessions set mix_in = null where id = 'c1c1c1c1-0000-0000-0000-000000000006'$$, 'erase lives');
select throws_ok($$update public.sessions set mix_in = '[["eat"]]' where id = 'c1c1c1c1-0000-0000-0000-000000000006'$$,
  '23514', 'mix-ins can only be erased', 'null to non-null refused');

-- set_participant_deck, curated
select is(public.set_participant_deck('d1d1d1d1-0000-0000-0000-000000000001', array['e1e1e1e1-0000-0000-0000-000000000001']::uuid[]), true, 'deck set');
select is((select deck from public.picks where participant_id = 'd1d1d1d1-0000-0000-0000-000000000001'),
  array['e1e1e1e1-0000-0000-0000-000000000001']::uuid[], 'deck stored');
select is((select mix_in from public.sessions where id = 'c1c1c1c1-0000-0000-0000-000000000001'), null, 'curated: sets erased');
select is(public.set_participant_deck('d1d1d1d1-0000-0000-0000-000000000001', array['e1e1e1e1-0000-0000-0000-000000000002']::uuid[]), false, 'second call false');
select is((select deck from public.picks where participant_id = 'd1d1d1d1-0000-0000-0000-000000000001'),
  array['e1e1e1e1-0000-0000-0000-000000000001']::uuid[], 'deck unchanged');

-- pending pool keeps sets
select is(public.set_participant_deck('d1d1d1d1-0000-0000-0000-000000000002', array['e1e1e1e1-0000-0000-0000-000000000003']::uuid[]), true, 'pending: deck set');
select is((select mix_in from public.sessions where id = 'c1c1c1c1-0000-0000-0000-000000000002'), '[["eat"]]'::jsonb, 'pending: sets kept');

-- no sets
select is(public.set_participant_deck('d1d1d1d1-0000-0000-0000-000000000005', array['e1e1e1e1-0000-0000-0000-000000000004']::uuid[]), true, 'no sets: deck set');
select is((select mix_in from public.sessions where id = 'c1c1c1c1-0000-0000-0000-000000000005'), null, 'no sets: still null');

-- pool decisions
select is(public.decide_pool_built('c1c1c1c1-0000-0000-0000-000000000003', current_setting('t.cards8')::jsonb), true, 'built');
select is((select mix_in from public.sessions where id = 'c1c1c1c1-0000-0000-0000-000000000003'), null, 'built: sets erased');
select is((select pool_status from public.sessions where id = 'c1c1c1c1-0000-0000-0000-000000000003'), 'built', 'built status');
select is((select count(*)::int from public.picks where participant_id = 'd1d1d1d1-0000-0000-0000-000000000003' and (free_text is not null or place_query is not null)), 0, 'built: texts erased');
select is(public.decide_pool_fallback('c1c1c1c1-0000-0000-0000-000000000004'), true, 'fallback');
select is((select mix_in from public.sessions where id = 'c1c1c1c1-0000-0000-0000-000000000004'), null, 'fallback: sets erased');
select is((select pool_status from public.sessions where id = 'c1c1c1c1-0000-0000-0000-000000000004'), 'fallback', 'fallback status');

-- Deletion
select lives_ok($$delete from public.sessions where id = 'c1c1c1c1-0000-0000-0000-0000000000a4'$$, 'delete session with sets');

-- Privileges
set local role anon;
select throws_ok($$select public.set_participant_deck(gen_random_uuid(), '{}'::uuid[])$$, '42501', null, 'anon: set_participant_deck');
select throws_ok($$select public.mix_in_ok('[["eat"]]'::jsonb)$$, '42501', null, 'anon: mix_in_ok');
reset role;
set local role authenticated;
select throws_ok($$select public.set_participant_deck(gen_random_uuid(), '{}'::uuid[])$$, '42501', null, 'authenticated: set_participant_deck');
select throws_ok($$select public.mix_in_ok('[["eat"]]'::jsonb)$$, '42501', null, 'authenticated: mix_in_ok');
reset role;

select * from finish();
rollback;
