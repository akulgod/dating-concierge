-- Preferences: nullable deck, picks table (constraints, claim and set-once
-- semantics, cascade, RLS). Runs as the owner role, like the server. Uses its
-- own fixture ids; never assumes an empty database.
begin;
create extension if not exists pgtap with schema extensions;

select plan(28);

-- Fixtures
insert into public.sessions (id, code, deck)
  values ('cccccccc-0000-0000-0000-000000000001', 'PicksTest0001', null);
insert into public.participants (id, session_id, role, token_hash) values
  ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'creator', repeat('d', 64)),
  ('dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000001', 'guest', repeat('e', 64));
insert into public.sessions (id, code, deck)
select 'cccccccc-0000-0000-0000-000000000002', 'PicksTest0002',
       array(select id from public.activities where position in (1, 2, 3) order by position);

-- Access
select ok((select relrowsecurity from pg_class where oid = 'public.picks'::regclass), 'RLS on picks');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'picks'), 0, 'no policies on picks');

set local role anon;
select throws_ok('select * from public.picks', '42501', null, 'anon cannot read picks');
select throws_ok(
  $$insert into public.picks (participant_id, categories) values (gen_random_uuid(), array['chill','active','culture'])$$,
  '42501', null, 'anon cannot write picks'
);
reset role;

set local role authenticated;
select throws_ok('select * from public.picks', '42501', null, 'authenticated cannot read picks');
select throws_ok(
  $$insert into public.picks (participant_id, categories) values (gen_random_uuid(), array['chill','active','culture'])$$,
  '42501', null, 'authenticated cannot write picks'
);
reset role;

set local role anon;
select throws_ok($$select public.is_distinct_text_array(array['a'])$$, '42501', null, 'anon cannot execute the helper');
reset role;

-- Schema (R8 / AT21)
select columns_are('public', 'picks', array['participant_id', 'categories', 'matched_ids', 'created_at', 'deck', 'free_text', 'place_query'],
  'picks columns (real-places adds free_text, place_query)');

-- Deck nullable (R19, AT31)
select lives_ok(
  $$insert into public.sessions (code, deck) values ('PicksTest0003', null)$$,
  'a session can start without a deck'
);
select throws_ok(
  $$insert into public.sessions (code, deck) values ('PicksTest0004', '{}')$$,
  '23514', null, 'a built deck is still non-empty'
);

update public.sessions
  set deck = array[(select id from public.activities where position = 1)]
  where id = 'cccccccc-0000-0000-0000-000000000001' and deck is null;
select is(
  (select deck from public.sessions where id = 'cccccccc-0000-0000-0000-000000000001'),
  array[(select id from public.activities where position = 1)],
  'deck set once (AT31)'
);
with u as (
  update public.sessions
    set deck = array[(select id from public.activities where position = 2)]
    where id = 'cccccccc-0000-0000-0000-000000000001' and deck is null
    returning 1
)
select is(
  (select count(*)::int from u),
  0,
  'a second conditional update changes nothing (AT31)'
);

select isnt((select deck from public.sessions where id = 'cccccccc-0000-0000-0000-000000000002'), null, 'legacy deck is still set (R19)');
select is((select cardinality(deck) from public.sessions where id = 'cccccccc-0000-0000-0000-000000000002'), 3, 'legacy deck keeps its 3 ids (R19)');

-- Categories (AT23)
select lives_ok(
  $$insert into public.picks (participant_id, categories, matched_ids)
    values ('dddddddd-0000-0000-0000-000000000001', array['food-drink','outdoors','chill'], null)$$,
  '3 valid chips, pending text'
);
select throws_ok(
  $$insert into public.picks (participant_id, categories) values ('dddddddd-0000-0000-0000-000000000002', array['chill','active'])$$,
  '23514', null, '2 chips rejected'
);
select throws_ok(
  $$insert into public.picks (participant_id, categories)
    values ('dddddddd-0000-0000-0000-000000000002', array['food-drink','entertainment','active','outdoors','culture','chill','chill'])$$,
  '23514', null, '7 values rejected'
);
select throws_ok(
  $$insert into public.picks (participant_id, categories) values ('dddddddd-0000-0000-0000-000000000002', array['chill','chill','active'])$$,
  '23514', null, 'duplicate chips rejected'
);
select throws_ok(
  $$insert into public.picks (participant_id, categories) values ('dddddddd-0000-0000-0000-000000000002', array['food-drink','active','nightlife'])$$,
  '23514', null, 'unknown chip rejected'
);
select lives_ok(
  $$insert into public.picks (participant_id, categories, matched_ids)
    values ('dddddddd-0000-0000-0000-000000000002', array['food-drink','entertainment','active','outdoors','culture','chill'], '{}')$$,
  'all 6 chips with no matches'
);

-- matched_ids
select throws_ok(
  $$update public.picks set matched_ids = array(select gen_random_uuid() from generate_series(1, 6))
    where participant_id = 'dddddddd-0000-0000-0000-000000000001'$$,
  '23514', null, '6 matched ids rejected'
);
select lives_ok(
  $$update public.picks set matched_ids = array(select gen_random_uuid() from generate_series(1, 5))
    where participant_id = 'dddddddd-0000-0000-0000-000000000001'$$,
  'exactly 5 matched ids allowed'
);

-- One row per participant (AT24, AT47)
select throws_ok(
  $$insert into public.picks (participant_id, categories)
    values ('dddddddd-0000-0000-0000-000000000001', array['culture','chill','active'])$$,
  '23505', null, 'a second plain insert is rejected'
);
with i as (
  insert into public.picks (participant_id, categories, matched_ids)
    values ('dddddddd-0000-0000-0000-000000000001', array['culture','chill','active'], null)
    on conflict (participant_id) do nothing returning 1
)
select is(
  (select count(*)::int from i),
  0,
  'a second claim inserts nothing (first submission wins)'
);
select is(
  (select categories from public.picks where participant_id = 'dddddddd-0000-0000-0000-000000000001'),
  array['food-drink','outdoors','chill'],
  'stored picks unchanged by the second claim (AT24)'
);

-- Fill only while pending
update public.picks set matched_ids = null where participant_id = 'dddddddd-0000-0000-0000-000000000001';
update public.picks set matched_ids = array[(select id from public.activities where position = 1)]
  where participant_id = 'dddddddd-0000-0000-0000-000000000001' and matched_ids is null;
update public.picks set matched_ids = array[(select id from public.activities where position = 2)]
  where participant_id = 'dddddddd-0000-0000-0000-000000000001' and matched_ids is null;
select is(
  (select matched_ids from public.picks where participant_id = 'dddddddd-0000-0000-0000-000000000001'),
  array[(select id from public.activities where position = 1)],
  'matched_ids filled once while pending; first value kept'
);

-- Cascade (AT33, R18)
delete from public.participants where id = 'dddddddd-0000-0000-0000-000000000002';
select is((select count(*)::int from public.picks where participant_id = 'dddddddd-0000-0000-0000-000000000002'), 0, 'deleting a participant deletes their picks');
delete from public.sessions where id = 'cccccccc-0000-0000-0000-000000000001';
select is((select count(*)::int from public.picks where participant_id = 'dddddddd-0000-0000-0000-000000000001'), 0, 'deleting a session deletes its picks');

select * from finish();
rollback;
