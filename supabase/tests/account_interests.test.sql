-- my-interests: account_interests table, shape check, write function. Runs as postgres.
begin;
create extension if not exists pgtap with schema extensions;

select plan(44);

insert into auth.users (id, instance_id, aud, role, email, is_anonymous, is_sso_user, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select ('bbbbbbbb-0000-0000-0000-00000000000' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  'ti0' || n || '@example.invalid', false, false, '{}', '{}', now(), now()
from generate_series(1, 5) n;

select has_table('public', 'account_interests', 'account_interests exists');
select is(array(select column_name::text from information_schema.columns where table_schema='public' and table_name='account_interests' order by 1),
  array['interests','user_id'], 'AT21: only user_id and interests');
select col_is_pk('public', 'account_interests', 'user_id', 'AT21: primary key user_id');
select is((select confdeltype::text from pg_constraint where conrelid = 'public.account_interests'::regclass and contype = 'f' and confrelid = 'auth.users'::regclass),
  'c', 'FK to auth.users cascades');
select is((select relrowsecurity from pg_class where oid = 'public.account_interests'::regclass), true, 'RLS on');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'account_interests'), 0, 'no policies');

set local role anon;
select throws_ok($$select * from public.account_interests$$, '42501');
select throws_ok($$insert into public.account_interests values ('bbbbbbbb-0000-0000-0000-000000000001', array['eat'])$$, '42501');
select throws_ok($$update public.account_interests set interests = array['eat']$$, '42501');
select throws_ok($$delete from public.account_interests$$, '42501');
select throws_ok($$select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000001', array['eat'])$$, '42501');
select throws_ok($$select public.interest_ids_ok(array['eat'])$$, '42501');
reset role;
set local role authenticated;
select throws_ok($$select * from public.account_interests$$, '42501');
select throws_ok($$insert into public.account_interests values ('bbbbbbbb-0000-0000-0000-000000000001', array['eat'])$$, '42501');
select throws_ok($$update public.account_interests set interests = array['eat']$$, '42501');
select throws_ok($$delete from public.account_interests$$, '42501');
select throws_ok($$select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000001', array['eat'])$$, '42501');
select throws_ok($$select public.interest_ids_ok(array['eat'])$$, '42501');
reset role;
select is(has_function_privilege('service_role', 'public.set_account_interests(uuid, text[])', 'execute'), true, 'service_role can execute set');

-- Writes
select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000001', array['eat','coffee','games']);
select is((select interests from public.account_interests where user_id = 'bbbbbbbb-0000-0000-0000-000000000001'),
  array['eat','coffee','games'], 'set stores the set');
select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000001', array['eat','coffee','parks']);
select is((select interests from public.account_interests where user_id = 'bbbbbbbb-0000-0000-0000-000000000001'),
  array['eat','coffee','parks'], 'a second set replaces the first');
select is((select count(*)::int from public.account_interests where user_id = 'bbbbbbbb-0000-0000-0000-000000000001'), 1, 'still one row');

select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000002', array['parks']);
select is((select cardinality(interests) from public.account_interests where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'), 1, 'one id');
select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000002', array['eat','drinks','coffee','games','parks','museums']);
select is((select cardinality(interests) from public.account_interests where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'), 6, 'six ids');

select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000001', '{}'::text[]);
select is((select count(*)::int from public.account_interests where user_id = 'bbbbbbbb-0000-0000-0000-000000000001'), 0, 'empty array deletes the row');
select lives_ok($$select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000001', null)$$, 'null on a missing row lives');
select is((select count(*)::int from public.account_interests where user_id = 'bbbbbbbb-0000-0000-0000-000000000001'), 0, 'still no row');

select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000003', array['eat']);
select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000003', array['parks']);
select is((select count(*)::int from public.account_interests where user_id = 'bbbbbbbb-0000-0000-0000-000000000003'), 1, 'consecutive sets leave one row');
select is((select interests from public.account_interests where user_id = 'bbbbbbbb-0000-0000-0000-000000000003'), array['parks'], 'last set wins');

select throws_ok($$select public.set_account_interests(null, array['eat'])$$, '22023');

-- Shape rejections
select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000004', array['eat']);
select throws_ok($$select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000004', array['eat','drinks','coffee','games','parks','museums','eat'])$$, '23514', null, '7 values');
select throws_ok($$select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000004', array['eat','drinks','coffee','games','parks','museums','extra'])$$, '23514', null, '7 distinct values');
select throws_ok($$select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000004', array['eat','eat'])$$, '23514', null, 'duplicate');
select throws_ok($$select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000004', array['eat', null])$$, '23514', null, 'null element');
select throws_ok($$select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000004', array['Eat'])$$, '23514', null, 'uppercase');
select throws_ok($$select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000004', array['food-drink'])$$, '23514', null, 'hyphen');
select throws_ok($$select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000004', array[repeat('a', 33)])$$, '23514', null, '33 chars');
select throws_ok($$select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000004', array[['eat'],['coffee']])$$, '23514', null, '2-D array');
select is((select interests from public.account_interests where user_id = 'bbbbbbbb-0000-0000-0000-000000000004'), array['eat'], 'rejected saves change nothing');

-- Retired values
select lives_ok($$select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000005', array['eat','nightclubs'])$$, 'a retired-looking id is storable by shape');

-- Deletion
delete from auth.users where id = 'bbbbbbbb-0000-0000-0000-000000000002';
select is((select count(*)::int from public.account_interests where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'), 0, 'row goes with the auth user');
select throws_ok($$select public.set_account_interests('bbbbbbbb-0000-0000-0000-000000000002', array['eat'])$$, '23503', null, 'write for a deleted user fails');
select is((select count(*)::int from public.account_interests where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'), 0, 'still no row for the deleted user');

-- Retention
update auth.users set last_sign_in_at = now() - interval '400 days' where id = 'bbbbbbbb-0000-0000-0000-000000000003';
select public.erase_expired_pick_texts();
select public.erase_old_area_bounds();
select public.purge_old_llm_calls();
select public.purge_old_password_attempts();
select is((select count(*)::int from public.account_interests where user_id = 'bbbbbbbb-0000-0000-0000-000000000003'), 1, 'cleanup functions keep interests');

select * from finish();
rollback;
