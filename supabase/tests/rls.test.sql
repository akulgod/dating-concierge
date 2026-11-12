-- Server-only access: the browser roles (anon, authenticated) can't touch any
-- core-loop table. Only service_role (the server's secret key) can.
begin;
create extension if not exists pgtap with schema extensions;

select plan(15);

select ok((select relrowsecurity from pg_class where oid = 'public.activities'::regclass),   'RLS on activities');
select ok((select relrowsecurity from pg_class where oid = 'public.sessions'::regclass),     'RLS on sessions');
select ok((select relrowsecurity from pg_class where oid = 'public.participants'::regclass), 'RLS on participants');
select ok((select relrowsecurity from pg_class where oid = 'public.swipes'::regclass),       'RLS on swipes');

select is(
  (select count(*)::int from pg_policies
    where schemaname = 'public' and tablename in ('activities', 'sessions', 'participants', 'swipes')),
  0,
  'no RLS policies: nothing is opened up to browser roles'
);

set local role anon;
select throws_ok('select * from public.activities',   '42501', null, 'anon cannot read activities');
select throws_ok('select * from public.sessions',     '42501', null, 'anon cannot read sessions');
select throws_ok('select * from public.participants', '42501', null, 'anon cannot read participants');
select throws_ok('select * from public.swipes',       '42501', null, 'anon cannot read swipes');
select throws_ok(
  $$insert into public.sessions (code, deck) values ('anonAttempt01', array[gen_random_uuid()])$$,
  '42501', null, 'anon cannot create sessions'
);
reset role;

set local role authenticated;
select throws_ok('select * from public.activities',   '42501', null, 'authenticated cannot read activities');
select throws_ok('select * from public.sessions',     '42501', null, 'authenticated cannot read sessions');
select throws_ok('select * from public.participants', '42501', null, 'authenticated cannot read participants');
select throws_ok('select * from public.swipes',       '42501', null, 'authenticated cannot read swipes');
select throws_ok(
  $$insert into public.swipes (participant_id, activity_id, liked) values (gen_random_uuid(), gen_random_uuid(), true)$$,
  '42501', null, 'authenticated cannot write swipes'
);
reset role;

select * from finish();
rollback;
