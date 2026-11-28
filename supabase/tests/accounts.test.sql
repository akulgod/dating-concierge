-- Accounts: auth lockdown (sign-up hook, photo stripping, flow_state tokens)
-- and the separation of account data from public. Runs as postgres.
begin;
create extension if not exists pgtap with schema extensions;

select plan(37);

-- Hook
select is(public.hook_before_user_created('{"user":{"app_metadata":{"provider":"email","providers":["email"]}}}'::jsonb),
  '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb, 'hook rejects email sign-up');
select is(public.hook_before_user_created('{"user":{"app_metadata":{"provider":"phone"}}}'::jsonb),
  '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb, 'hook rejects phone');
select is(public.hook_before_user_created('{"user":{"is_anonymous":true,"app_metadata":{"provider":"google"}}}'::jsonb),
  '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb, 'hook rejects anonymous');
select is(public.hook_before_user_created('{"user":{"app_metadata":{"provider":"github"}}}'::jsonb),
  '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb, 'hook rejects github');
select is(public.hook_before_user_created('{"user":{"app_metadata":{"provider":"sso:abc"}}}'::jsonb),
  '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb, 'hook rejects sso');
select is(public.hook_before_user_created('{"user":{}}'::jsonb),
  '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb, 'hook rejects a payload without app_metadata');
select is(public.hook_before_user_created('{}'::jsonb),
  '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb, 'hook rejects an empty payload');
select is(public.hook_before_user_created('{"user":{"app_metadata":{"provider":"google","providers":["google"]}}}'::jsonb),
  '{}'::jsonb, 'hook allows Google');
select is(public.hook_before_user_created('{"user":{"app_metadata":{"provider":"email","created_by":"owner"},"user_metadata":{"created_by":"owner"}}}'::jsonb),
  '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb, 'a marker can''t open sign-up');
select is(public.hook_before_user_created('{"user":{"aud":"authenticated","email":"t@example.invalid","identities":[],"app_metadata":{"provider":"email","providers":["email"]},"is_anonymous":false,"user_metadata":{}},"metadata":{"name":"before-user-created"}}'::jsonb),
  '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb, 'real sign-up payload is rejected');
select is(has_function_privilege('anon', 'public.hook_before_user_created(jsonb)', 'execute'), false, 'anon cannot execute the hook');
select is(has_function_privilege('authenticated', 'public.hook_before_user_created(jsonb)', 'execute'), false, 'authenticated cannot execute the hook');
select is(has_function_privilege('supabase_auth_admin', 'public.hook_before_user_created(jsonb)', 'execute'), true, 'auth admin can execute the hook');

-- Photo stripping
insert into auth.users (id, instance_id, aud, role, email, is_anonymous, is_sso_user, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  't01@example.invalid', false, false, '{"provider":"google"}',
  '{"name":"N","full_name":"N F","avatar_url":"https://x/a","picture":"https://x/p","email":"t01@example.invalid"}', now(), now());
select is((select raw_user_meta_data from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  '{"name":"N","full_name":"N F","email":"t01@example.invalid"}'::jsonb, 'insert strips avatar_url and picture, keeps the rest');
update auth.users set raw_user_meta_data = raw_user_meta_data || '{"picture":"https://x/p2"}'
  where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select is((select raw_user_meta_data ? 'picture' from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  false, 'update strips picture again');
insert into auth.users (id, instance_id, aud, role, email, is_anonymous, is_sso_user, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('aaaaaaaa-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  't02@example.invalid', false, false, '{}', null, now(), now());
select is((select raw_user_meta_data from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000002'),
  null, 'null metadata stays null');

select is((select tgenabled::text from pg_trigger where tgrelid = 'auth.users'::regclass and tgname = 'strip_user_photo' and not tgisinternal), 'O', 'strip_user_photo enabled');
select is((select tgenabled::text from pg_trigger where tgrelid = 'auth.identities'::regclass and tgname = 'strip_identity_photo' and not tgisinternal), 'O', 'strip_identity_photo enabled');
select is((select tgenabled::text from pg_trigger where tgrelid = 'auth.flow_state'::regclass and tgname = 'drop_flow_provider_tokens' and not tgisinternal), 'O', 'drop_flow_provider_tokens enabled');
select ok((select bool_and(tgtype & 2 = 2 and tgtype & 1 = 1 and tgtype & 4 = 4 and tgtype & 16 = 16) and count(*) = 3
  from pg_trigger where not tgisinternal and (
    (tgrelid = 'auth.users'::regclass and tgname = 'strip_user_photo') or
    (tgrelid = 'auth.identities'::regclass and tgname = 'strip_identity_photo') or
    (tgrelid = 'auth.flow_state'::regclass and tgname = 'drop_flow_provider_tokens'))),
  'all three triggers are BEFORE ROW INSERT OR UPDATE');

insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'g-1', 'aaaaaaaa-0000-0000-0000-000000000001',
  '{"sub":"g-1","picture":"https://x/p","avatar_url":"https://x/a","name":"N"}', 'google', now(), now());
select is((select identity_data from auth.identities where id = 'aaaaaaaa-0000-0000-0000-0000000000a1'),
  '{"sub":"g-1","name":"N"}'::jsonb, 'identity insert strips photo');
update auth.identities set identity_data = identity_data || '{"picture":"https://x/p2"}'
  where id = 'aaaaaaaa-0000-0000-0000-0000000000a1';
select is((select identity_data ? 'picture' from auth.identities where id = 'aaaaaaaa-0000-0000-0000-0000000000a1'),
  false, 'identity update strips photo');

-- Flow state
insert into auth.flow_state (id, provider_type, authentication_method, email_optional, provider_access_token, provider_refresh_token, created_at, updated_at)
values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'google', 'oauth', false, 'ya29.x', '1//x', now(), now());
select is((select provider_access_token is null and provider_refresh_token is null from auth.flow_state where id = 'aaaaaaaa-0000-0000-0000-0000000000f1'),
  true, 'flow_state insert drops Google tokens');
update auth.flow_state set provider_access_token = 'ya29.y', provider_refresh_token = '1//y'
  where id = 'aaaaaaaa-0000-0000-0000-0000000000f1';
select is((select provider_access_token is null and provider_refresh_token is null from auth.flow_state where id = 'aaaaaaaa-0000-0000-0000-0000000000f1'),
  true, 'flow_state update drops Google tokens');

-- Separation and schema
select is((select count(*)::int from pg_constraint c join pg_class t on t.oid = c.conrelid join pg_namespace n on n.oid = t.relnamespace
  where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and n.nspname = 'public'
  and c.conrelid not in ('public.account_interests'::regclass, 'public.saved_plans'::regclass, 'public.plan_match_requests'::regclass, 'public.account_profiles'::regclass)), 0, 'only account-owned tables reference auth.users');
select is((select count(*)::int from information_schema.columns where table_schema = 'public'
  and column_name in ('email','name','full_name','avatar_url','picture','phone','user_id','auth_user_id')
  and not (table_name in ('account_interests', 'saved_plans', 'plan_match_requests', 'account_profiles') and column_name = 'user_id')
  and not (table_name = 'account_profiles' and column_name = 'name')), 0, 'no account columns in public');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 0, 'every public table has RLS');
select is((select count(*)::int from pg_policies where schemaname = 'public'), 0, 'no policies in public');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert')
  or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete'))), 0, 'anon reaches no public table');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and (has_table_privilege('authenticated', c.oid, 'select') or has_table_privilege('authenticated', c.oid, 'insert')
  or has_table_privilege('authenticated', c.oid, 'update') or has_table_privilege('authenticated', c.oid, 'delete'))), 0, 'authenticated reaches no public table');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon executes no public function');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')), 0, 'authenticated executes no public function');

insert into public.sessions (id, code, deck) values ('eeeeeeee-0000-0000-0000-0000000000c2', 'AcctTest0002', null);
insert into public.participants (id, session_id, role, token_hash)
  values ('ffffffff-0000-0000-0000-0000000000c2', 'eeeeeeee-0000-0000-0000-0000000000c2', 'creator', repeat('c', 64));
insert into public.swipes (participant_id, activity_id, liked)
  select 'ffffffff-0000-0000-0000-0000000000c2', id, true from public.activities where active limit 1;
delete from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000002';
select is((select count(*)::int from public.sessions where id = 'eeeeeeee-0000-0000-0000-0000000000c2'), 1, 'session survives auth user deletion');
select is((select count(*)::int from public.participants where id = 'ffffffff-0000-0000-0000-0000000000c2'), 1, 'participant survives auth user deletion');
select is((select count(*)::int from public.swipes where participant_id = 'ffffffff-0000-0000-0000-0000000000c2'), 1, 'swipe survives auth user deletion');

-- Cascade rule
create table public.t02_owned (user_id uuid not null references auth.users(id) on delete cascade);
alter table public.t02_owned enable row level security;
insert into auth.users (id, instance_id, aud, role, email, is_anonymous, is_sso_user, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('aaaaaaaa-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  't03@example.invalid', false, false, '{}', '{}', now(), now());
insert into public.t02_owned values ('aaaaaaaa-0000-0000-0000-000000000003');
delete from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000003';
select is((select count(*)::int from public.t02_owned), 0, 'an account-owned row goes with the user');

-- Retention
insert into auth.users (id, instance_id, aud, role, email, is_anonymous, is_sso_user, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, last_sign_in_at)
values ('aaaaaaaa-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  't04@example.invalid', false, false, '{}', '{}', now() - interval '401 days', now() - interval '401 days', now() - interval '400 days');
select public.erase_expired_pick_texts();
select public.erase_old_area_bounds();
select public.purge_old_llm_calls();
select is((select count(*)::int from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000004'), 1, 'cleanup keeps idle accounts');

select * from finish();
rollback;
