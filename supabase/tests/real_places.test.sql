-- real-places schema: chip set, area, pool state, stored picks text, pool_cards, card check, writers, erase.
-- Runs as the owner role, like the server. Own fixture ids; every count is scoped to them.
begin;
create extension if not exists pgtap with schema extensions;

select plan(109);

select set_config('t.cards8', '[
  {"position":1,"place_id":"ChIJp1","kind":"restaurant"},
  {"position":2,"place_id":"ChIJp2","kind":"bar"},
  {"position":3,"place_id":"ChIJp3","kind":"cafe"},
  {"position":4,"place_id":"ChIJp4","kind":"bowling_alley"},
  {"position":5,"place_id":"ChIJp5","kind":"arcade"},
  {"position":6,"place_id":"ChIJp6","kind":"escape_room"},
  {"position":7,"place_id":"ChIJp7","kind":"park"},
  {"position":8,"place_id":"ChIJp8","kind":"museum"}]', true);
select set_config('t.cards7', (select jsonb_path_query_array(current_setting('t.cards8')::jsonb, '$[0 to 6]')::text), true);

-- Fixtures
insert into public.sessions (id, code, deck, chip_set, area_text, area_place_id, area_south, area_west, area_north, area_east, area_bounds_at, pool_status) values
  ('a1a1a1a1-0000-0000-0000-000000000001', 'PlacesTest0001', null, 'places', 'Koregaon Park, Pune', 'ChIJtest', 18.53, 73.88, 18.55, 73.91, now(), 'pending');
insert into public.sessions (id, code, deck, chip_set) values
  ('a1a1a1a1-0000-0000-0000-000000000002', 'PlacesTest0002', null, 'places');
insert into public.sessions (id, code, deck) values
  ('a1a1a1a1-0000-0000-0000-000000000003', 'PlacesTest0003', null);
insert into public.sessions (id, code, deck, chip_set, area_text, area_place_id, pool_status) values
  ('a1a1a1a1-0000-0000-0000-000000000004', 'PlacesTest0004', null, 'places', 'Pune', 'ChIJpune', 'pending');
insert into public.sessions (id, code, deck, chip_set, area_text, area_place_id, pool_status, created_at, expires_at) values
  ('a1a1a1a1-0000-0000-0000-000000000005', 'PlacesTest0005', null, 'places', 'Pune', 'ChIJpune', 'pending',
    now() - interval '7 days 1 minute', now() - interval '1 minute'),
  ('a1a1a1a1-0000-0000-0000-000000000006', 'PlacesTest0006', null, 'places', 'Pune', 'ChIJpune', 'pending',
    now() - interval '7 days 1 minute', now() + interval '1 hour');
insert into public.sessions (id, code, deck, chip_set, area_text, area_place_id, area_south, area_west, area_north, area_east, area_bounds_at, pool_status) values
  ('a1a1a1a1-0000-0000-0000-000000000007', 'PlacesTest0007', null, 'places', 'Pune', 'ChIJpune', 18.5, 73.8, 18.6, 73.9, now(), 'built'),
  ('a1a1a1a1-0000-0000-0000-000000000008', 'PlacesTest0008', null, 'places', 'Pune', 'ChIJpune', 18.5, 73.8, 18.6, 73.9, now() - interval '29 days 1 minute', 'built'),
  ('a1a1a1a1-0000-0000-0000-000000000009', 'PlacesTest0009', null, 'places', 'Pune', 'ChIJpune', 18.5, 73.8, 18.6, 73.9, now() - interval '28 days 23 hours', 'built');
insert into public.participants (id, session_id, role, token_hash) values
  ('b1b1b1b1-0000-0000-0000-000000000001', 'a1a1a1a1-0000-0000-0000-000000000001', 'creator', repeat('1', 64)),
  ('b1b1b1b1-0000-0000-0000-000000000011', 'a1a1a1a1-0000-0000-0000-000000000001', 'guest', repeat('2', 64)),
  ('b1b1b1b1-0000-0000-0000-000000000002', 'a1a1a1a1-0000-0000-0000-000000000002', 'creator', repeat('3', 64)),
  ('b1b1b1b1-0000-0000-0000-000000000003', 'a1a1a1a1-0000-0000-0000-000000000003', 'creator', repeat('4', 64)),
  ('b1b1b1b1-0000-0000-0000-000000000004', 'a1a1a1a1-0000-0000-0000-000000000004', 'creator', repeat('5', 64)),
  ('b1b1b1b1-0000-0000-0000-000000000014', 'a1a1a1a1-0000-0000-0000-000000000004', 'guest', repeat('6', 64)),
  ('b1b1b1b1-0000-0000-0000-000000000005', 'a1a1a1a1-0000-0000-0000-000000000005', 'creator', repeat('7', 64)),
  ('b1b1b1b1-0000-0000-0000-000000000006', 'a1a1a1a1-0000-0000-0000-000000000006', 'creator', repeat('8', 64)),
  ('b1b1b1b1-0000-0000-0000-000000000007', 'a1a1a1a1-0000-0000-0000-000000000007', 'creator', repeat('9', 64));
insert into public.picks (participant_id, categories) values
  ('b1b1b1b1-0000-0000-0000-000000000001', array['eat','parks','museums']),
  ('b1b1b1b1-0000-0000-0000-000000000011', array['eat','drinks','games']),
  ('b1b1b1b1-0000-0000-0000-000000000002', array['eat','drinks','coffee']);
insert into public.picks (participant_id, categories, free_text, place_query) values
  ('b1b1b1b1-0000-0000-0000-000000000004', array['eat','drinks','coffee'], 'sushi', 'sushi'),
  ('b1b1b1b1-0000-0000-0000-000000000014', array['eat','drinks','coffee'], 'pizza', 'pizza'),
  ('b1b1b1b1-0000-0000-0000-000000000005', array['eat','drinks','coffee'], 'expired text', 'expired q'),
  ('b1b1b1b1-0000-0000-0000-000000000006', array['eat','drinks','coffee'], 'live text', 'live q');

-- 1. Columns
select has_column('public', 'sessions', 'chip_set', 'sessions.chip_set');
select col_type_is('public', 'sessions', 'chip_set', 'text', 'chip_set is text');
select col_not_null('public', 'sessions', 'chip_set', 'chip_set not null');
select col_default_is('public', 'sessions', 'chip_set', 'classic', 'chip_set defaults to classic');
select col_type_is('public', 'sessions', 'area_text', 'text', 'area_text is text');
select col_type_is('public', 'sessions', 'area_place_id', 'text', 'area_place_id is text');
select col_type_is('public', 'sessions', 'area_south', 'double precision', 'area_south is double precision');
select col_type_is('public', 'sessions', 'area_west', 'double precision', 'area_west is double precision');
select col_type_is('public', 'sessions', 'area_north', 'double precision', 'area_north is double precision');
select col_type_is('public', 'sessions', 'area_east', 'double precision', 'area_east is double precision');
select col_type_is('public', 'sessions', 'area_bounds_at', 'timestamp with time zone', 'area_bounds_at is timestamptz');
select col_type_is('public', 'sessions', 'pool_status', 'text', 'pool_status is text');
select col_type_is('public', 'sessions', 'pool_claimed_at', 'timestamp with time zone', 'pool_claimed_at is timestamptz');
select has_column('public', 'picks', 'free_text', 'picks.free_text');
select has_column('public', 'picks', 'place_query', 'picks.place_query');

-- 2. AT37
select columns_are('public', 'pool_cards', array['id','session_id','position','place_id','kind','created_at'],
  'AT37: pool_cards holds no Google content column');

-- 3. R38
select is((select chip_set from public.sessions where id = 'a1a1a1a1-0000-0000-0000-000000000003'), 'classic',
  'a session inserted without chip_set is classic (R38)');

-- 4. RLS
select ok((select relrowsecurity from pg_class where oid = 'public.pool_cards'::regclass), 'RLS on pool_cards');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'pool_cards'), 0, 'no policies on pool_cards');

-- 5. Access
set local role anon;
select throws_ok($$select * from public.pool_cards$$, '42501', null, 'anon cannot read pool_cards');
select throws_ok($$select area_text from public.sessions$$, '42501', null, 'anon cannot read area_text');
select throws_ok($$select area_bounds_at from public.sessions$$, '42501', null, 'anon cannot read area_bounds_at');
select throws_ok($$select free_text from public.picks$$, '42501', null, 'anon cannot read free_text');
select throws_ok($$select public.fill_pick(gen_random_uuid(), '{}'::uuid[], 'x', 'x')$$, '42501', null, 'anon cannot call fill_pick');
select throws_ok($$select public.decide_pool_built(gen_random_uuid(), '[]'::jsonb)$$, '42501', null, 'anon cannot call decide_pool_built');
select throws_ok($$select public.decide_pool_fallback(gen_random_uuid())$$, '42501', null, 'anon cannot call decide_pool_fallback');
select throws_ok($$select public.erase_expired_pick_texts()$$, '42501', null, 'anon cannot call erase_expired_pick_texts');
select throws_ok($$select public.erase_old_area_bounds()$$, '42501', null, 'anon cannot call erase_old_area_bounds');
reset role;
set local role authenticated;
select throws_ok($$select * from public.pool_cards$$, '42501', null, 'authenticated cannot read pool_cards');
select throws_ok($$select area_text from public.sessions$$, '42501', null, 'authenticated cannot read area_text');
select throws_ok($$select area_bounds_at from public.sessions$$, '42501', null, 'authenticated cannot read area_bounds_at');
select throws_ok($$select free_text from public.picks$$, '42501', null, 'authenticated cannot read free_text');
select throws_ok($$select public.fill_pick(gen_random_uuid(), '{}'::uuid[], 'x', 'x')$$, '42501', null, 'authenticated cannot call fill_pick');
select throws_ok($$select public.decide_pool_built(gen_random_uuid(), '[]'::jsonb)$$, '42501', null, 'authenticated cannot call decide_pool_built');
select throws_ok($$select public.decide_pool_fallback(gen_random_uuid())$$, '42501', null, 'authenticated cannot call decide_pool_fallback');
select throws_ok($$select public.erase_expired_pick_texts()$$, '42501', null, 'authenticated cannot call erase_expired_pick_texts');
select throws_ok($$select public.erase_old_area_bounds()$$, '42501', null, 'authenticated cannot call erase_old_area_bounds');
reset role;

-- 6-12. Session checks
select throws_ok($$insert into public.sessions (code, deck, chip_set, area_text, pool_status) values ('PlacesBad0001', null, 'places', 'Pune', 'pending')$$,
  '23514', null, 'area_text without area_place_id');
select throws_ok($$insert into public.sessions (code, deck, chip_set, area_place_id, pool_status) values ('PlacesBad0002', null, 'places', 'ChIJx', 'pending')$$,
  '23514', null, 'area_place_id without area_text');
select throws_ok($$insert into public.sessions (code, deck, chip_set, area_text, area_place_id, area_south, area_west, area_north, area_east, pool_status) values ('PlacesBad0003', null, 'places', 'Pune', 'ChIJx', 18.5, 73.8, 18.6, 73.9, 'pending')$$,
  '23514', null, 'bounds without area_bounds_at');
select throws_ok($$insert into public.sessions (code, deck, chip_set, area_text, area_place_id, area_bounds_at, pool_status) values ('PlacesBad0004', null, 'places', 'Pune', 'ChIJx', now(), 'pending')$$,
  '23514', null, 'area_bounds_at without bounds');
select throws_ok($$insert into public.sessions (code, deck, chip_set, area_south, area_west, area_north, area_east, area_bounds_at) values ('PlacesBad0005', null, 'places', 18.5, 73.8, 18.6, 73.9, now())$$,
  '23514', null, 'bounds without an area');
select throws_ok($$insert into public.sessions (code, deck, chip_set, area_text, area_place_id, pool_status) values ('PlacesBad0006', null, 'places', 'x', 'ChIJx', 'pending')$$,
  '23514', null, 'area_text of 1 char');
select throws_ok($$insert into public.sessions (code, deck, chip_set, area_text, area_place_id, pool_status) values ('PlacesBad0007', null, 'places', repeat('x', 61), 'ChIJx', 'pending')$$,
  '23514', null, 'area_text of 61 chars');
select throws_ok($$insert into public.sessions (code, deck, chip_set, area_text, area_place_id, pool_status) values ('PlacesBad0008', null, 'places', 'Pune', 'Ch IJ', 'pending')$$,
  '23514', null, 'area_place_id with a space');
select throws_ok($$insert into public.sessions (code, deck, chip_set, area_text, area_place_id, pool_status) values ('PlacesBad0009', null, 'places', 'Pune', repeat('a', 301), 'pending')$$,
  '23514', null, 'area_place_id of 301 chars');
select throws_ok($$insert into public.sessions (code, deck, chip_set, area_text, area_place_id, pool_status) values ('PlacesBad0010', null, 'classic', 'Pune', 'ChIJx', 'pending')$$,
  '23514', null, 'an area on a classic session');
select throws_ok($$insert into public.sessions (code, deck, chip_set, area_text, area_place_id, area_south, area_west, area_north, area_east, area_bounds_at, pool_status) values ('PlacesBad0011', null, 'places', 'Pune', 'ChIJx', 18.6, 73.8, 18.5, 73.9, now(), 'pending')$$,
  '23514', null, 'area_south > area_north');
select throws_ok($$insert into public.sessions (code, deck, chip_set, pool_status) values ('PlacesBad0012', null, 'places', 'pending')$$,
  '23514', null, 'pool_status pending with no area');
select throws_ok($$insert into public.sessions (code, deck, chip_set, area_text, area_place_id) values ('PlacesBad0013', null, 'places', 'Pune', 'ChIJx')$$,
  '23514', null, 'pool_status null with an area');
select throws_ok($$insert into public.sessions (code, deck, chip_set, area_text, area_place_id, pool_status) values ('PlacesBad0014', null, 'places', 'Pune', 'ChIJx', 'other')$$,
  '23514', null, 'pool_status other');
select throws_ok($$insert into public.sessions (code, deck, chip_set) values ('PlacesBad0015', null, 'other')$$,
  '23514', null, 'chip_set other');
select lives_ok($$update public.sessions set area_south = null, area_west = null, area_north = null, area_east = null, area_bounds_at = null
  where id = 'a1a1a1a1-0000-0000-0000-000000000007'$$, 'AT57: bounds group is separately nullable');

-- 14-15. Picks checks
select throws_ok($$insert into public.picks (participant_id, categories) values ('b1b1b1b1-0000-0000-0000-000000000003', array['eat','chill','parks'])$$,
  '23514', null, 'mixed chip sets');
select throws_ok($$insert into public.picks (participant_id, categories) values ('b1b1b1b1-0000-0000-0000-000000000003', array['eat','parks'])$$,
  '23514', null, '2 places chips');
select throws_ok($$insert into public.picks (participant_id, categories) values ('b1b1b1b1-0000-0000-0000-000000000003', array['eat','eat','parks'])$$,
  '23514', null, 'duplicate places chips');
select throws_ok($$insert into public.picks (participant_id, categories, free_text) values ('b1b1b1b1-0000-0000-0000-000000000003', array['eat','drinks','parks'], repeat('x', 201))$$,
  '23514', null, 'free_text of 201 chars');
select throws_ok($$insert into public.picks (participant_id, categories, free_text) values ('b1b1b1b1-0000-0000-0000-000000000003', array['eat','drinks','parks'], '')$$,
  '23514', null, 'empty free_text');
select throws_ok($$insert into public.picks (participant_id, categories, place_query) values ('b1b1b1b1-0000-0000-0000-000000000003', array['eat','drinks','parks'], repeat('x', 41))$$,
  '23514', null, 'place_query of 41 chars');
select lives_ok($$insert into public.picks (participant_id, categories) values ('b1b1b1b1-0000-0000-0000-000000000003', array['eat','drinks','coffee','games','parks','museums'])$$,
  'a places set of 6');
select lives_ok($$insert into public.picks (participant_id, categories) values ('b1b1b1b1-0000-0000-0000-000000000007', array['chill','active','culture'])$$,
  'a classic set of 3');

-- 16-18. fill_pick
select is(public.fill_pick('b1b1b1b1-0000-0000-0000-000000000001', '{}'::uuid[], 'Japanese food, somewhere cosy', 'japanese restaurant'), true,
  'AT11: fill_pick finishes a pending pick');
select results_eq($$select matched_ids, free_text, place_query from public.picks where participant_id = 'b1b1b1b1-0000-0000-0000-000000000001'$$,
  $$values ('{}'::uuid[], 'Japanese food, somewhere cosy'::text, 'japanese restaurant'::text)$$, 'the pick holds ids, text and query');
select is(public.fill_pick('b1b1b1b1-0000-0000-0000-000000000001', '{}'::uuid[], 'other', 'other'), false, 'a second fill_pick returns false');
select results_eq($$select free_text, place_query from public.picks where participant_id = 'b1b1b1b1-0000-0000-0000-000000000001'$$,
  $$values ('Japanese food, somewhere cosy'::text, 'japanese restaurant'::text)$$, 'the row is unchanged by a second fill_pick');
select is(public.fill_pick('b1b1b1b1-0000-0000-0000-000000000002', '{}'::uuid[], 'secret', 'ramen'), true,
  'AT12: fill_pick on a session with no pending pool returns true');
select results_eq($$select free_text, place_query from public.picks where participant_id = 'b1b1b1b1-0000-0000-0000-000000000002'$$,
  $$values (null::text, null::text)$$, 'AT12: text and query are not kept when the pool is not pending');

-- 19-25. Pool claim and outcome
with u as (update public.sessions set pool_claimed_at = now()
    where id = 'a1a1a1a1-0000-0000-0000-000000000001' and pool_status = 'pending' and pool_claimed_at is null returning 1)
  select is(count(*)::int, 1, 'the first claim wins') from u;
with u as (update public.sessions set pool_claimed_at = now()
    where id = 'a1a1a1a1-0000-0000-0000-000000000001' and pool_status = 'pending' and pool_claimed_at is null returning 1)
  select is(count(*)::int, 0, 'the second claim loses') from u;
select is(public.fill_pick('b1b1b1b1-0000-0000-0000-000000000011', '{}'::uuid[], 'rooftop bar with Sam', 'rooftop bar'), true, 'guest finishes with text');
select throws_ok($$select public.decide_pool_built('a1a1a1a1-0000-0000-0000-000000000001', current_setting('t.cards7')::jsonb)$$,
  '23514', null, '7 cards are rejected');
select is((select pool_status from public.sessions where id = 'a1a1a1a1-0000-0000-0000-000000000001'), 'pending', 'a rejected build leaves the pool pending');
select is((select count(*)::int from public.pool_cards where session_id = 'a1a1a1a1-0000-0000-0000-000000000001'), 0, 'a rejected build leaves no cards');
select is((select count(*)::int from public.picks where participant_id in ('b1b1b1b1-0000-0000-0000-000000000001', 'b1b1b1b1-0000-0000-0000-000000000011') and free_text is not null and place_query is not null),
  2, 'a rejected build keeps the texts');
select is(public.decide_pool_built('a1a1a1a1-0000-0000-0000-000000000001', current_setting('t.cards8')::jsonb), true, 'AT13: decide_pool_built returns true');
select results_eq($$select
    (select pool_status from public.sessions where id = 'a1a1a1a1-0000-0000-0000-000000000001'),
    (select count(*)::int from public.pool_cards where session_id = 'a1a1a1a1-0000-0000-0000-000000000001'),
    (select count(*)::int from public.picks where participant_id in ('b1b1b1b1-0000-0000-0000-000000000001', 'b1b1b1b1-0000-0000-0000-000000000011')
      and (free_text is not null or place_query is not null))$$,
  $$values ('built'::text, 8, 0)$$, 'AT13: built, 8 cards and no stored text, in one read');
select results_eq($$select place_id, kind from public.pool_cards where session_id = 'a1a1a1a1-0000-0000-0000-000000000001' and position = 1$$,
  $$values ('ChIJp1'::text, 'restaurant'::text)$$, 'card 1 holds its place id and kind');
select is(public.decide_pool_built('a1a1a1a1-0000-0000-0000-000000000001', current_setting('t.cards8')::jsonb), false, 'decide once: built again returns false');
select is(public.decide_pool_fallback('a1a1a1a1-0000-0000-0000-000000000001'), false, 'decide once: fallback after built returns false');
select results_eq($$select pool_status, (select count(*)::int from public.pool_cards where session_id = 'a1a1a1a1-0000-0000-0000-000000000001') from public.sessions where id = 'a1a1a1a1-0000-0000-0000-000000000001'$$,
  $$values ('built'::text, 8)$$, 'still built with 8 cards');
select is(public.decide_pool_fallback('a1a1a1a1-0000-0000-0000-000000000004'), true, 'AT14: decide_pool_fallback returns true');
select results_eq($$select
    (select pool_status from public.sessions where id = 'a1a1a1a1-0000-0000-0000-000000000004'),
    (select count(*)::int from public.picks where participant_id in ('b1b1b1b1-0000-0000-0000-000000000004', 'b1b1b1b1-0000-0000-0000-000000000014')
      and (free_text is not null or place_query is not null))$$,
  $$values ('fallback'::text, 0)$$, 'AT14: fallback and no stored text');
select is(public.decide_pool_built('a1a1a1a1-0000-0000-0000-000000000004', current_setting('t.cards8')::jsonb), false, 'AT14: built after fallback returns false');
select is((select count(*)::int from public.pool_cards where session_id = 'a1a1a1a1-0000-0000-0000-000000000004'), 0, 'AT14: no cards after fallback');

select throws_ok($$insert into public.pool_cards (session_id, position, place_id, kind) values ('a1a1a1a1-0000-0000-0000-000000000002', 9, 'ChIJa', 'bar')$$,
  '23514', null, 'pool_cards position 9');
select throws_ok($$insert into public.pool_cards (session_id, position, place_id, kind) values ('a1a1a1a1-0000-0000-0000-000000000002', 1, 'bad id', 'bar')$$,
  '23514', null, 'pool_cards place id with a space');
select throws_ok($$insert into public.pool_cards (session_id, position, place_id, kind) values ('a1a1a1a1-0000-0000-0000-000000000002', 1, '', 'bar')$$,
  '23514', null, 'pool_cards empty place id');
select throws_ok($$insert into public.pool_cards (session_id, position, place_id, kind) values ('a1a1a1a1-0000-0000-0000-000000000002', 1, 'ChIJa', 'cinema')$$,
  '23514', null, 'pool_cards kind cinema');
select lives_ok($$insert into public.pool_cards (session_id, position, place_id, kind) values ('a1a1a1a1-0000-0000-0000-000000000002', 1, 'ChIJa', 'bar')$$,
  'a valid pool card');
select throws_ok($$insert into public.pool_cards (session_id, position, place_id, kind) values ('a1a1a1a1-0000-0000-0000-000000000002', 1, 'ChIJb', 'bar')$$,
  '23505', null, 'duplicate position in a session');
select throws_ok($$insert into public.pool_cards (session_id, position, place_id, kind) values ('a1a1a1a1-0000-0000-0000-000000000002', 2, 'ChIJa', 'bar')$$,
  '23505', null, 'duplicate place id in a session');

-- 26-28. Swipes
select lives_ok($$insert into public.swipes (participant_id, activity_id, liked)
  select 'b1b1b1b1-0000-0000-0000-000000000011', id, true from public.pool_cards
  where session_id = 'a1a1a1a1-0000-0000-0000-000000000001' and position = 2$$, 'AT39: a guest swipes a pool card of their own session');
select lives_ok($$insert into public.swipes (participant_id, activity_id, liked)
  select 'b1b1b1b1-0000-0000-0000-000000000001', id, false from public.activities limit 1$$, 'a catalogue swipe still works');
select throws_ok($$insert into public.swipes (participant_id, activity_id, liked)
  select 'b1b1b1b1-0000-0000-0000-000000000002', id, true from public.pool_cards
  where session_id = 'a1a1a1a1-0000-0000-0000-000000000001' and position = 2$$, '23503', null, 'AT39: a pool card of another session is rejected');
select throws_ok($$insert into public.swipes (participant_id, activity_id, liked)
  values ('b1b1b1b1-0000-0000-0000-000000000001', gen_random_uuid(), true)$$, '23503', null, 'an unknown card id is rejected');
select throws_ok($$insert into public.swipes (participant_id, activity_id, liked)
  select 'b1b1b1b1-0000-0000-0000-000000000011', id, false from public.pool_cards
  where session_id = 'a1a1a1a1-0000-0000-0000-000000000001' and position = 2$$, '23505', null, 'a second swipe on the same pool card is rejected');

-- 29. AT15
insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values
  ('ffffffff-0000-0000-0000-0000000000a1', 'gpt-6-luna', 'ok', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e',
   '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', array['bowling']);
select cmp_ok(public.erase_expired_pick_texts(), '>=', 1, 'AT15: erase_expired_pick_texts erased at least one row');
select results_eq($$select free_text, place_query from public.picks where participant_id = 'b1b1b1b1-0000-0000-0000-000000000005'$$,
  $$values (null::text, null::text)$$, 'AT15: the expired session text is erased');
select results_eq($$select free_text, place_query from public.picks where participant_id = 'b1b1b1b1-0000-0000-0000-000000000006'$$,
  $$values ('live text'::text, 'live q'::text)$$, 'AT15: the live session text is kept');
select is((select count(*)::int from public.sessions where id = 'a1a1a1a1-0000-0000-0000-000000000005'), 1, 'AT15: the expired session row still exists');
select is((select count(*)::int from public.llm_calls where id = 'ffffffff-0000-0000-0000-0000000000a1'), 1, 'AT15: llm_calls rows are untouched');

-- 30. AT57
select cmp_ok(public.erase_old_area_bounds(), '>=', 1, 'AT57: erase_old_area_bounds erased at least one session');
select results_eq($$select area_south, area_west, area_north, area_east, area_bounds_at, area_text, area_place_id from public.sessions where id = 'a1a1a1a1-0000-0000-0000-000000000008'$$,
  $$values (null::double precision, null::double precision, null::double precision, null::double precision, null::timestamptz, 'Pune'::text, 'ChIJpune'::text)$$,
  'AT57: a 29-day-old bound is erased, text and place id kept');
select results_eq($$select area_south, area_north, area_bounds_at is not null from public.sessions where id = 'a1a1a1a1-0000-0000-0000-000000000009'$$,
  $$values (18.5::double precision, 18.6::double precision, true)$$, 'AT57: a 28-day-old bound is kept');
select is((select count(*)::int from public.sessions where id between 'a1a1a1a1-0000-0000-0000-000000000001' and 'a1a1a1a1-0000-0000-0000-000000000009'
  and area_bounds_at < now() - interval '30 days'), 0, 'AT57: no bound is older than 30 days');

-- 31. AT44
delete from public.sessions where id = 'a1a1a1a1-0000-0000-0000-000000000001';
select is((select count(*)::int from public.pool_cards where session_id = 'a1a1a1a1-0000-0000-0000-000000000001'), 0, 'AT44: pool_cards cascade');
select is((select count(*)::int from public.participants where session_id = 'a1a1a1a1-0000-0000-0000-000000000001'), 0, 'AT44: participants cascade');
select is((select count(*)::int from public.picks where participant_id in ('b1b1b1b1-0000-0000-0000-000000000001', 'b1b1b1b1-0000-0000-0000-000000000011')), 0, 'AT44: picks cascade');
select is((select count(*)::int from public.swipes where participant_id in ('b1b1b1b1-0000-0000-0000-000000000001', 'b1b1b1b1-0000-0000-0000-000000000011')), 0, 'AT44: swipes cascade');

select * from finish();
rollback;
