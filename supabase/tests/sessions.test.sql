-- Schema rules for sessions, participants and swipes. Runs as the owner role,
-- like the server. Uses its own fixture ids; never assumes an empty database.
begin;
create extension if not exists pgtap with schema extensions;

select plan(13);

-- Seeded catalogue
select ok((select count(*) from public.activities where active) >= 25, 'at least 25 active activities seeded');
select is((select count(distinct position)::int from public.activities), (select count(*)::int from public.activities), 'activity positions are unique');

-- Fixtures: a session whose deck is the first 3 seeded activities.
insert into public.sessions (id, code, deck)
select 'aaaaaaaa-0000-0000-0000-000000000001', 'TestCode0001',
       array(select id from public.activities where position in (1, 2, 3) order by position);

select is(
  (select expires_at - created_at from public.sessions where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  interval '7 days',
  'sessions expire 7 days after creation by default (R16)'
);

-- AT8: the deck is a snapshot; catalogue changes don't alter it.
create temp table deck_before as
  select deck from public.sessions where id = 'aaaaaaaa-0000-0000-0000-000000000001';
update public.activities set active = false, title = 'Changed' where position = 1;
insert into public.activities (position, slug, title, category, emoji, blurb)
  values (9001, 'test-new-activity', 'Test', 'chill', '🧪', 'Added after the session started.');
select is(
  (select deck from public.sessions where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  (select deck from deck_before),
  'AT8: session deck is unchanged after the catalogue changes'
);

-- Code format (R3)
select throws_ok(
  $$insert into public.sessions (code, deck) values ('short', array[gen_random_uuid()])$$,
  '23514', null, 'codes shorter than 10 chars are rejected'
);
select throws_ok(
  $$insert into public.sessions (code, deck) values ('has-dash-123', array[gen_random_uuid()])$$,
  '23514', null, 'codes outside [A-Za-z0-9] are rejected'
);
select throws_ok(
  $$insert into public.sessions (code, deck) values ('TestCode0001', array[gen_random_uuid()])$$,
  '23505', null, 'codes are unique'
);
select throws_ok(
  $$insert into public.sessions (code, deck) values ('EmptyDeck001', '{}')$$,
  '23514', null, 'a session needs a non-empty deck'
);

-- Participants: one creator, one guest (R5)
insert into public.participants (id, session_id, role, token_hash) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'creator', repeat('a', 64)),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'guest',   repeat('b', 64));
select throws_ok(
  $$insert into public.participants (session_id, role, token_hash)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'guest', repeat('c', 64))$$,
  '23514', 'session_full', 'a second guest is rejected (session is full)'
);
select throws_ok(
  $$insert into public.participants (session_id, role, token_hash)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'creator', 'not-a-sha256')$$,
  '23514', null, 'token_hash must be a hex SHA-256'
);

-- Swipes: one per participant per activity
insert into public.swipes (participant_id, activity_id, liked)
select 'bbbbbbbb-0000-0000-0000-000000000001', id, true from public.activities where position = 2;
select throws_ok(
  $$insert into public.swipes (participant_id, activity_id, liked)
    select 'bbbbbbbb-0000-0000-0000-000000000001', id, false from public.activities where position = 2$$,
  '23505', null, 'a participant can swipe each activity only once'
);

-- Deleting a session (expiry cleanup) removes its participants and swipes.
delete from public.sessions where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select is(
  (select count(*)::int from public.participants where session_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  0, 'deleting a session deletes its participants'
);
select is(
  (select count(*)::int from public.swipes where participant_id in
    ('bbbbbbbb-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002')),
  0, 'deleting a session deletes its swipes'
);

select * from finish();
rollback;
