-- group-profiles: account_profiles table, name and interest checks, write functions. Runs as postgres.
begin;
create extension if not exists pgtap with schema extensions;
select plan(87);

insert into auth.users (id, instance_id, aud, role, email, is_anonymous, is_sso_user, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select ('cccccccc-0000-0000-0000-00000000000' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  'gp0' || n || '@example.invalid', false, false, '{}', '{}', now(), now()
from generate_series(1, 4) n;

select has_table('public', 'account_profiles', 'account_profiles exists');
select is(array(select column_name::text from information_schema.columns where table_schema='public' and table_name='account_profiles' order by 1),
  array['created_at','id','interests','kind','name','name_key','source','updated_at','user_id'], 'exact columns');
select is((select confdeltype::text from pg_constraint where conrelid = 'public.account_profiles'::regclass and contype = 'f' and confrelid = 'auth.users'::regclass), 'c', 'FK cascades');
select is((select relrowsecurity from pg_class where oid = 'public.account_profiles'::regclass), true, 'RLS on');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'account_profiles'), 0, 'no policies');
select has_index('public', 'account_profiles', 'account_profiles_name_unique', 'unique index');

set local role anon;
select throws_ok($$select * from public.account_profiles$$, '42501');
select throws_ok($$insert into public.account_profiles (user_id, kind, name, name_key, interests) values ('cccccccc-0000-0000-0000-000000000001', 'friend', 'A', 'a', array['eat'])$$, '42501');
select throws_ok($$update public.account_profiles set name = 'B'$$, '42501');
select throws_ok($$delete from public.account_profiles$$, '42501');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000001', 'friend', 'A', 'a', array['eat'])$$, '42501');
select throws_ok($$select public.update_account_profile('cccccccc-0000-0000-0000-000000000001', gen_random_uuid(), 'A', 'a', array['eat'])$$, '42501');
select throws_ok($$select public.profile_name_ok('A')$$, '42501');
reset role;
set local role authenticated;
select throws_ok($$select * from public.account_profiles$$, '42501');
select throws_ok($$insert into public.account_profiles (user_id, kind, name, name_key, interests) values ('cccccccc-0000-0000-0000-000000000001', 'friend', 'A', 'a', array['eat'])$$, '42501');
select throws_ok($$update public.account_profiles set name = 'B'$$, '42501');
select throws_ok($$delete from public.account_profiles$$, '42501');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000001', 'friend', 'A', 'a', array['eat'])$$, '42501');
select throws_ok($$select public.update_account_profile('cccccccc-0000-0000-0000-000000000001', gen_random_uuid(), 'A', 'a', array['eat'])$$, '42501');
select throws_ok($$select public.profile_name_ok('A')$$, '42501');
reset role;
select is(has_function_privilege('service_role', 'public.create_account_profile(uuid, text, text, text, text[])', 'execute'), true, 'service_role can create');
select is(has_function_privilege('service_role', 'public.update_account_profile(uuid, uuid, text, text, text[])', 'execute'), true, 'service_role can update');

select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000001', 'friend', 'Sam', 'sam', array['eat','games']), 'created', 'create');
select is((select name || '|' || name_key || '|' || interests::text from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001'), 'Sam|sam|{eat,games}', 'stored values');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000001', 'friend', 'sam', 'sam', array['eat']), 'duplicate', 'duplicate key');
select is((select count(*)::int from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001' and kind = 'friend' and name_key <> 'pat'), 1, 'still one friend');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000001', 'group', 'Sam', 'sam', array['parks']), 'created', 'same key other kind');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000002', 'friend', 'Sam', 'sam', array['eat']), 'created', 'same name other account');

select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', '', 'bad0', array['eat'])$$, '23514', null, 'bad name 0');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', ' Sam', 'bad1', array['eat'])$$, '23514', null, 'bad name 1');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', 'Sam ', 'bad2', array['eat'])$$, '23514', null, 'bad name 2');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', 'Sam  Lee', 'bad3', array['eat'])$$, '23514', null, 'bad name 3');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', repeat('a',31), 'bad4', array['eat'])$$, '23514', null, 'bad name 4');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', 'sam@x.io', 'bad5', array['eat'])$$, '23514', null, 'bad name 5');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', 'www.sam', 'bad6', array['eat'])$$, '23514', null, 'bad name 6');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', 'HTTP sam', 'bad7', array['eat'])$$, '23514', null, 'bad name 7');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', 'Sam 0712345', 'bad8', array['eat'])$$, '23514', null, 'bad name 8');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', '<b>Sam</b>', 'bad9', array['eat'])$$, '23514', null, 'bad name 9');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', E'Sam\tLee', 'bad10', array['eat'])$$, '23514', null, 'bad name 10');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', repeat('a',30), 'ok0', array['eat']), 'created', 'good name 0');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', 'Sam 071234', 'ok1', array['eat']), 'created', 'good name 1');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', 'Zoë', 'ok2', array['eat']), 'created', 'good name 2');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', '李雷', 'ok3', array['eat']), 'created', 'good name 3');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', 'Sam & Jo', 'ok4', array['eat']), 'created', 'good name 4');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', 'Mia 🎳', 'ok5', array['eat']), 'created', 'good name 5');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'friend', 'O''Brien-Smith.', 'ok6', array['eat']), 'created', 'good name 6');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'group', 'I0', 'i0', '{}'::text[])$$, '23514', null, 'bad interests 0');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'group', 'I1', 'i1', array['eat','drinks','coffee','games','parks','museums','extra'])$$, '23514', null, 'bad interests 1');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'group', 'I2', 'i2', array['eat','eat'])$$, '23514', null, 'bad interests 2');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'group', 'I3', 'i3', array['Eat'])$$, '23514', null, 'bad interests 3');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'group', 'I4', 'i4', array[null]::text[])$$, '23514', null, 'bad interests 4');
select lives_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000003', 'group', 'Shape', 'shape', array['bowling'])$$, 'shape-valid id lives');
select lives_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000004', 'friend', 'f' || n, 'f' || n, array['eat']) from generate_series(1, 20) n$$, '20 friends');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000004', 'friend', 'f21', 'f21', array['eat']), 'limit', '21st friend');
select is((select count(*)::int from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000004' and kind = 'friend' and name_key <> 'pat'), 20, 'still 20');
select lives_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000004', 'group', 'g' || n, 'g' || n, array['eat']) from generate_series(1, 9) n$$, '9 groups');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000004', 'group', 'g10', 'g10', array['eat']), 'created', '10th group');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000004', 'group', 'g11', 'g11', array['eat']), 'limit', '11th group');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000004', 'zzz', 'z', 'z', array['eat']), 'limit', 'unknown kind');

update public.account_profiles set created_at = created_at - interval '1 hour', updated_at = updated_at - interval '1 hour' where user_id = 'cccccccc-0000-0000-0000-000000000001';
select is(public.update_account_profile('cccccccc-0000-0000-0000-000000000001', (select id from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001' and kind = 'friend' and name_key <> 'pat'), 'Sammy', 'sammy', array['eat','coffee']), 'updated', 'update');
select is((select name || '|' || interests::text || '|' || kind from public.account_profiles where id = (select id from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001' and kind = 'friend' and name_key <> 'pat')), 'Sammy|{eat,coffee}|friend', 'updated values, kind kept');
select ok((select updated_at > created_at from public.account_profiles where id = (select id from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001' and kind = 'friend' and name_key <> 'pat')), 'updated_at moved');
select is(public.update_account_profile('cccccccc-0000-0000-0000-000000000001', (select id from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001' and kind = 'friend' and name_key <> 'pat'), 'Sam', 'sam', array['eat']), 'updated', 'rename back to own old key');
select is(public.update_account_profile('cccccccc-0000-0000-0000-000000000001', (select id from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001' and kind = 'friend' and name_key <> 'pat'), 'Sammy', 'sammy', array['eat','coffee']), 'updated', 'rename again');
select is(public.create_account_profile('cccccccc-0000-0000-0000-000000000001', 'friend', 'Pat', 'pat', array['eat']), 'created', 'second friend');
select is(public.update_account_profile('cccccccc-0000-0000-0000-000000000001', (select id from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001' and name_key = 'pat'), 'Sammy', 'sammy', array['eat']), 'duplicate', 'update to existing key');
select is((select name from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001' and name_key = 'pat'), 'Pat', 'row unchanged after duplicate');
select is(public.update_account_profile('cccccccc-0000-0000-0000-000000000001', (select id from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001' and kind = 'group'), 'Sammy', 'sammy', array['eat']), 'updated', 'other kind may share a key');
select throws_ok($$select public.update_account_profile('cccccccc-0000-0000-0000-000000000001', (select id from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001' and name_key = 'sammy' and kind = 'friend' and name_key <> 'pat'), 'Sam@x', 'samx', array['eat'])$$, '23514', null, 'invalid name on update');
select is((select name || '|' || interests::text from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001' and kind = 'friend' and name_key = 'sammy'), 'Sammy|{eat,coffee}', 'row unchanged after invalid update');
select is(public.update_account_profile('cccccccc-0000-0000-0000-000000000002', (select id from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001' and kind = 'friend' and name_key <> 'pat'), 'X', 'x', array['eat']), 'not_found', 'cross-account update');
select is((select name from public.account_profiles where id = (select id from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001' and kind = 'friend' and name_key <> 'pat')), 'Sammy', 'victim unchanged');
select is(public.update_account_profile('cccccccc-0000-0000-0000-000000000002', gen_random_uuid(), 'X', 'x', array['eat']), 'not_found', 'random id');
select throws_ok($$select public.create_account_profile(null, 'friend', 'X', 'x', array['eat'])$$, '22023');
select throws_ok($$select public.update_account_profile(null, gen_random_uuid(), 'X', 'x', array['eat'])$$, '22023');

delete from auth.users where id = 'cccccccc-0000-0000-0000-000000000001';
select is((select count(*)::int from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000001'), 0, 'u1 rows gone');
select is((select count(*)::int from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000002'), 1, 'u2 rows kept');
select throws_ok($$select public.create_account_profile('cccccccc-0000-0000-0000-000000000001', 'friend', 'X', 'x', array['eat'])$$, '23503', null, 'deleted user');
select public.erase_expired_pick_texts();
select public.erase_old_area_bounds();
select public.purge_old_llm_calls();
select public.purge_old_password_attempts();
select public.purge_plan_handoffs();
select is((select count(*)::int from public.account_profiles where user_id = 'cccccccc-0000-0000-0000-000000000002'), 1, 'cleanup keeps profiles');
select is(public.profile_name_ok('Sam Lee'), true, 'plain name ok');
select is(public.profile_name_ok(U&'\00A0'), false, 'only a no-break space refused');
select is(public.profile_name_ok(U&'\3000'), false, 'only an ideographic space refused');
select is(public.profile_name_ok(U&'Sam\00A0Lee'), false, 'no-break space inside refused');
select is(public.profile_name_ok(U&'\200B'), false, 'only a zero-width space refused');
select is(public.profile_name_ok(U&'Sam\200BLee'), false, 'zero-width space inside refused');
select is(public.profile_name_ok(U&'Sam\2060'), false, 'word joiner refused');
select is(public.profile_name_ok('Zoë 🎳'), true, 'letters and emoji ok');
select * from finish();
rollback;
