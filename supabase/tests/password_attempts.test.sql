-- accounts R39/A11: password-attempt limit table and functions. Own fixture keys only.
begin;
create extension if not exists pgtap with schema extensions;

select plan(33);

delete from public.password_attempts where key_hash in (repeat('a', 64), repeat('b', 64), repeat('c', 64));

-- Access
select ok((select relrowsecurity from pg_class where oid = 'public.password_attempts'::regclass), 'RLS on password_attempts');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'password_attempts'), 0, 'no policies on password_attempts');
set local role anon;
select throws_ok($$select * from public.password_attempts$$, '42501', null, 'anon cannot select');
select throws_ok($$insert into public.password_attempts (key_hash) values (repeat('a', 64))$$, '42501', null, 'anon cannot insert');
select throws_ok($$update public.password_attempts set key_hash = repeat('b', 64)$$, '42501', null, 'anon cannot update');
select throws_ok($$delete from public.password_attempts$$, '42501', null, 'anon cannot delete');
select throws_ok($$select public.begin_password_attempt(repeat('a', 64))$$, '42501', null, 'anon cannot begin');
select throws_ok($$select public.forget_password_attempt(1)$$, '42501', null, 'anon cannot forget');
select throws_ok($$select public.purge_old_password_attempts()$$, '42501', null, 'anon cannot purge');
reset role;
set local role authenticated;
select throws_ok($$select * from public.password_attempts$$, '42501', null, 'authenticated cannot select');
select throws_ok($$insert into public.password_attempts (key_hash) values (repeat('a', 64))$$, '42501', null, 'authenticated cannot insert');
select throws_ok($$update public.password_attempts set key_hash = repeat('b', 64)$$, '42501', null, 'authenticated cannot update');
select throws_ok($$delete from public.password_attempts$$, '42501', null, 'authenticated cannot delete');
select throws_ok($$select public.begin_password_attempt(repeat('a', 64))$$, '42501', null, 'authenticated cannot begin');
select throws_ok($$select public.forget_password_attempt(1)$$, '42501', null, 'authenticated cannot forget');
select throws_ok($$select public.purge_old_password_attempts()$$, '42501', null, 'authenticated cannot purge');
reset role;

-- Schema
select columns_are('public', 'password_attempts', array['id','key_hash','attempted_at'], 'no email, IP or user id');
select has_index('public', 'password_attempts', 'password_attempts_key_time_idx', 'key/time index');
select has_index('public', 'password_attempts', 'password_attempts_time_idx', 'time index');
select throws_ok($$insert into public.password_attempts (key_hash) values ('abc')$$, '23514', null, 'key must be 64 hex');
select throws_ok($$select public.begin_password_attempt('ABC')$$, '22023', null, 'begin rejects non-hex key');
select throws_ok($$select public.begin_password_attempt(null)$$, '22023', null, 'begin rejects null key');

-- Window
select is((select count(public.begin_password_attempt(repeat('a', 64)))::int from generate_series(1, 10)), 10, 'first ten are allowed');
select is(public.begin_password_attempt(repeat('a', 64)), null, 'the 11th is refused');
select is((select count(*)::int from public.password_attempts where key_hash = repeat('a', 64)), 10, 'refused attempt adds no row');
select isnt(public.begin_password_attempt(repeat('b', 64)), null, 'other emails unaffected');

update public.password_attempts set attempted_at = now() - interval '15 minutes'
  where key_hash = repeat('a', 64) and id = (select min(id) from public.password_attempts where key_hash = repeat('a', 64));
select isnt(public.begin_password_attempt(repeat('a', 64)), null, 'works again 15 minutes after the first failure');
select is((select count(*)::int from public.password_attempts where key_hash = repeat('a', 64) and attempted_at <= now() - interval '15 minutes'), 0, 'the old row was purged');

delete from public.password_attempts where key_hash = repeat('a', 64);
insert into public.password_attempts (key_hash, attempted_at) select repeat('a', 64), now() - interval '14 minutes' from generate_series(1, 10);
select is(public.begin_password_attempt(repeat('a', 64)), null, '14 minutes is still inside the window');

create temp table t_id as select public.begin_password_attempt(repeat('c', 64)) as id;
select is((select count(*)::int from public.password_attempts where key_hash = repeat('c', 64)), 1, 'attempt recorded');
select public.forget_password_attempt((select id from t_id));
select is((select count(*)::int from public.password_attempts where key_hash = repeat('c', 64)), 0, 'a success does not count');

delete from public.password_attempts where key_hash = repeat('c', 64);
insert into public.password_attempts (key_hash, attempted_at) values (repeat('c', 64), now() - interval '16 minutes'), (repeat('c', 64), now() - interval '1 minute');
select cmp_ok(public.purge_old_password_attempts(), '>=', 1, 'purge removes old rows');
select is((select count(*)::int from public.password_attempts where key_hash = repeat('c', 64)), 1, 'purge keeps the 1-minute row');

select * from finish();
rollback;
