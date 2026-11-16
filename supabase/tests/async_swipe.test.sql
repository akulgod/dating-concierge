-- Async swipe: per-participant picks.deck (set once, 1-5 ids) and
-- participants.round2_finished_at. Runs as the owner role, like the server.
-- Own fixture ids; never assumes an empty database.
begin;
create extension if not exists pgtap with schema extensions;

select plan(26);

-- Fixtures
insert into public.sessions (id, code, deck)
  values ('eeeeeeee-0000-0000-0000-000000000001', 'AsyncTest0001', null);
insert into public.participants (id, session_id, role, token_hash) values
  ('ffffffff-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', 'creator', repeat('a', 64)),
  ('ffffffff-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-000000000001', 'guest', repeat('b', 64));
insert into public.picks (participant_id, categories) values
  ('ffffffff-0000-0000-0000-000000000001', array['chill','active','culture']),
  ('ffffffff-0000-0000-0000-000000000002', array['food-drink','outdoors','chill']);

-- Schema
select has_column('public', 'picks', 'deck', 'picks.deck exists');
select col_type_is('public', 'picks', 'deck', 'uuid[]', 'picks.deck is uuid[]');
select col_is_null('public', 'picks', 'deck', 'picks.deck is nullable');
select has_column('public', 'participants', 'round2_finished_at', 'round2_finished_at exists');
select col_type_is('public', 'participants', 'round2_finished_at', 'timestamp with time zone', 'round2_finished_at is timestamptz');
select col_is_null('public', 'participants', 'round2_finished_at', 'round2_finished_at is nullable');
select columns_are('public', 'picks', array['participant_id', 'categories', 'matched_ids', 'created_at', 'deck', 'free_text', 'place_query'],
  'picks columns (real-places adds free_text, place_query)');
select is(
  (select deck from public.picks where participant_id = 'ffffffff-0000-0000-0000-000000000001'),
  null, 'a new picks row has a null deck');

-- Size bounds
select throws_ok(
  $$update public.picks set deck = '{}' where participant_id = 'ffffffff-0000-0000-0000-000000000001'$$,
  '23514', null, 'empty deck rejected');
select throws_ok(
  $$update public.picks set deck = array(select gen_random_uuid() from generate_series(1, 6))
    where participant_id = 'ffffffff-0000-0000-0000-000000000001'$$,
  '23514', null, '6-card deck rejected');
select lives_ok(
  $$update public.picks set deck = array[gen_random_uuid()] where participant_id = 'ffffffff-0000-0000-0000-000000000001'$$,
  'a 1-card deck is allowed');
update public.picks set deck = null where participant_id = 'ffffffff-0000-0000-0000-000000000001';
select lives_ok(
  $$update public.picks
      set deck = array(select id from public.activities where position between 1 and 5 order by position)
      where participant_id = 'ffffffff-0000-0000-0000-000000000001' and deck is null$$,
  'a 5-card deck is set while null');

-- Set once
with u as (
  update public.picks
    set deck = array(select id from public.activities where position between 6 and 10 order by position)
    where participant_id = 'ffffffff-0000-0000-0000-000000000001' and deck is null
    returning 1
)
select is((select count(*)::int from u), 0, 'a second conditional update changes nothing');
select is(
  (select deck from public.picks where participant_id = 'ffffffff-0000-0000-0000-000000000001'),
  array(select id from public.activities where position between 1 and 5 order by position),
  'deck keeps the first 5 ids in order');

-- AT20: catalogue changes do not touch a stored deck
create temp table deck_before as
  select deck from public.picks where participant_id = 'ffffffff-0000-0000-0000-000000000001';
update public.activities set active = false where position = 1;
select is(
  (select deck from public.picks where participant_id = 'ffffffff-0000-0000-0000-000000000001'),
  (select deck from deck_before),
  'retiring an activity leaves the deck unchanged (AT20)');

-- round2_finished_at
select throws_ok(
  $$update public.participants set round2_finished_at = now() where id = 'ffffffff-0000-0000-0000-000000000002'$$,
  '23514', null, 'round 2 cannot finish before round 1');
update public.participants set finished_at = now() where id = 'ffffffff-0000-0000-0000-000000000002';
select lives_ok(
  $$update public.participants set round2_finished_at = now() where id = 'ffffffff-0000-0000-0000-000000000002'$$,
  'round 2 can finish after round 1');

-- Access
set local role anon;
select throws_ok('select deck from public.picks', '42501', null, 'anon cannot read picks.deck');
select throws_ok('select round2_finished_at from public.participants', '42501', null, 'anon cannot read round2_finished_at');
reset role;
set local role authenticated;
select throws_ok('select deck from public.picks', '42501', null, 'authenticated cannot read picks.deck');
select throws_ok('select round2_finished_at from public.participants', '42501', null, 'authenticated cannot read round2_finished_at');
reset role;

select ok((select relrowsecurity from pg_class where oid = 'public.picks'::regclass), 'RLS on picks');
select ok((select relrowsecurity from pg_class where oid = 'public.participants'::regclass), 'RLS on participants');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename in ('picks', 'participants')), 0, 'no policies on picks or participants');

-- AT28 cascade
delete from public.sessions where id = 'eeeeeeee-0000-0000-0000-000000000001';
select is((select count(*)::int from public.participants where id in ('ffffffff-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000002')), 0, 'participants deleted with the session');
select is((select count(*)::int from public.picks where participant_id in ('ffffffff-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000002')), 0, 'picks (and decks) deleted with the session');

select * from finish();
rollback;
