-- shared-link-profiles: friend link functions and purge. Runs as postgres.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, instance_id, aud, role, email, is_anonymous, is_sso_user, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select ('13131313-0000-0000-0000-00000000000' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  'plf0' || n || '@example.invalid', false, false, '{}', '{}', now(), now()
from generate_series(1, 3) n;

create temp table h as select n, encode(sha256(convert_to('code-' || n,'UTF8')),'hex') as hash
  from unnest(array['A','B','F','W','NEW','U3','P','X1','X2']) n;
grant all on h to anon, authenticated;

-- privileges
set local role anon;
select throws_ok($$select public.check_profile_link(repeat('a',64))$$,'42501');
select throws_ok($$select * from public.save_profile_link(repeat('a',64), array['eat'])$$,'42501');
select throws_ok($$select public.remove_profile_link(repeat('a',64))$$,'42501');
select throws_ok($$select public.purge_profile_links()$$,'42501');
reset role;
set local role authenticated;
select throws_ok($$select public.check_profile_link(repeat('a',64))$$,'42501');
select throws_ok($$select * from public.save_profile_link(repeat('a',64), array['eat'])$$,'42501');
select throws_ok($$select public.remove_profile_link(repeat('a',64))$$,'42501');
select throws_ok($$select public.purge_profile_links()$$,'42501');
reset role;
select is(has_function_privilege('service_role','public.check_profile_link(text)','execute'),true,'service_role check');
select is(has_function_privilege('service_role','public.save_profile_link(text, text[])','execute'),true,'service_role save');
select is(has_function_privilege('service_role','public.remove_profile_link(text)','execute'),true,'service_role remove');
select is(has_function_privilege('service_role','public.purge_profile_links()','execute'),true,'service_role purge');
select is(pg_get_function_result('public.save_profile_link(text, text[])'::regprocedure),'TABLE(outcome text, valid_until timestamp with time zone)','save result columns');

-- check
select is(public.create_profile_ask('13131313-0000-0000-0000-000000000001','Ann','ann',(select hash from h where n='A')),'created','ask A');
select is(public.check_profile_link((select hash from h where n='A')),true,'check fresh');
select is(public.check_profile_link('nothex'),false,'check malformed');
select is(public.check_profile_link(null),false,'check null');
select is(public.check_profile_link(repeat('a',64)),false,'check unknown');

-- save
select is((select outcome from public.save_profile_link((select hash from h where n='A'), array['eat','games'])),'saved','save');
select is((select valid_until from public.save_profile_link((select hash from h where n='A'), array['eat','games'])),(select expires_at from public.profile_links where code_hash=(select hash from h where n='A')),'save returns expiry');
select is((select interests from public.account_profiles where user_id='13131313-0000-0000-0000-000000000001' and name_key='ann'),array['eat','games'],'interests saved');
select is((select count(*)::int from public.profile_link_taps t join public.account_profiles p on p.id=t.profile_id where p.user_id='13131313-0000-0000-0000-000000000001'),2,'two taps so far');
select is((select outcome from public.save_profile_link((select hash from h where n='A'), array['parks'])),'saved','save again');
select is((select interests from public.account_profiles where user_id='13131313-0000-0000-0000-000000000001' and name_key='ann'),array['parks'],'interests replaced');
select throws_ok($$select * from public.save_profile_link((select hash from h where n='A'), '{}'::text[])$$,'23514');
select is((select interests from public.account_profiles where user_id='13131313-0000-0000-0000-000000000001' and name_key='ann'),array['parks'],'interests unchanged after invalid');
select is((select count(*)::int from public.profile_link_taps t join public.account_profiles p on p.id=t.profile_id where p.user_id='13131313-0000-0000-0000-000000000001'),3,'tap count unchanged by invalid save');

-- rate limit
select is(public.create_profile_ask('13131313-0000-0000-0000-000000000001','Bob','bob',(select hash from h where n='B')),'created','ask B');
insert into public.profile_link_taps (profile_id) select p.id from public.account_profiles p, generate_series(1,9) where p.user_id='13131313-0000-0000-0000-000000000001' and p.name_key='bob';
select is((select outcome from public.save_profile_link((select hash from h where n='B'), array['eat'])),'saved','10th save');
select results_eq($$select outcome, valid_until from public.save_profile_link((select hash from h where n='B'), array['games'])$$,$$values ('limited'::text, null::timestamptz)$$,'11th limited');
select is((select interests from public.account_profiles where user_id='13131313-0000-0000-0000-000000000001' and name_key='bob'),array['eat'],'interests unchanged when limited');
update public.profile_link_taps set created_at=now()-interval '61 minutes' where profile_id=(select id from public.account_profiles where user_id='13131313-0000-0000-0000-000000000001' and name_key='bob');
select is((select outcome from public.save_profile_link((select hash from h where n='B'), array['games'])),'saved','saved after an hour');
-- limited again, then remove still works
insert into public.profile_link_taps (profile_id) select p.id from public.account_profiles p, generate_series(1,9) where p.user_id='13131313-0000-0000-0000-000000000001' and p.name_key='bob';
select is((select outcome from public.save_profile_link((select hash from h where n='B'), array['eat'])),'limited','limited again');
select is(public.remove_profile_link((select hash from h where n='B')),'removed','remove while limited');
select is((select count(*)::int from public.account_profiles where user_id='13131313-0000-0000-0000-000000000001' and name_key='bob'),0,'bob gone');

-- expiry
update public.profile_links set expires_at=now()+interval '1 minute' where code_hash=(select hash from h where n='A');
select is(public.check_profile_link((select hash from h where n='A')),true,'check near expiry');
select is((select outcome from public.save_profile_link((select hash from h where n='A'), array['eat'])),'saved','save near expiry');
update public.profile_links set expires_at=now()-interval '1 minute' where code_hash=(select hash from h where n='A');
select is(public.check_profile_link((select hash from h where n='A')),false,'check expired');
select results_eq($$select outcome, valid_until from public.save_profile_link((select hash from h where n='A'), array['games'])$$,$$values ('gone'::text, null::timestamptz)$$,'save expired');
select is((select interests from public.account_profiles where user_id='13131313-0000-0000-0000-000000000001' and name_key='ann'),array['eat'],'interests unchanged when expired');
select is(public.remove_profile_link((select hash from h where n='A')),'gone','remove expired');
select is((select count(*)::int from public.account_profiles where user_id='13131313-0000-0000-0000-000000000001' and name_key='ann'),1,'expired remove keeps row');

-- stopped, replaced
select is(public.create_profile_ask('13131313-0000-0000-0000-000000000002','Cy','cy',(select hash from h where n='X1')),'created','ask X1');
select is(public.stop_profile_link('13131313-0000-0000-0000-000000000002',(select id from public.account_profiles where user_id='13131313-0000-0000-0000-000000000002' and name_key='cy')),'stopped','stop');
select is(public.check_profile_link((select hash from h where n='X1')),false,'stopped check');
select is((select outcome from public.save_profile_link((select hash from h where n='X1'), array['eat'])),'gone','stopped save');
select is(public.remove_profile_link((select hash from h where n='X1')),'gone','stopped remove');
select is(public.renew_profile_link('13131313-0000-0000-0000-000000000002',(select id from public.account_profiles where user_id='13131313-0000-0000-0000-000000000002' and name_key='cy'),(select hash from h where n='X2')),'renewed','renew');
select is(public.renew_profile_link('13131313-0000-0000-0000-000000000002',(select id from public.account_profiles where user_id='13131313-0000-0000-0000-000000000002' and name_key='cy'),(select hash from h where n='NEW')),'renewed','renew again');
select is(public.check_profile_link((select hash from h where n='X2')),false,'old hash check');
select is((select outcome from public.save_profile_link((select hash from h where n='X2'), array['eat'])),'gone','old hash save');
select is(public.check_profile_link((select hash from h where n='NEW')),true,'new hash check');
-- profile deleted
delete from public.account_profiles where user_id='13131313-0000-0000-0000-000000000002' and name_key='cy';
select is(public.check_profile_link((select hash from h where n='NEW')),false,'deleted profile check');
select is((select outcome from public.save_profile_link((select hash from h where n='NEW'), array['eat'])),'gone','deleted profile save');
-- account deleted
select is(public.create_profile_ask('13131313-0000-0000-0000-000000000003','Dee','dee',(select hash from h where n='U3')),'created','ask U3');
delete from auth.users where id='13131313-0000-0000-0000-000000000003';
select is(public.check_profile_link((select hash from h where n='U3')),false,'deleted account check');
select is((select outcome from public.save_profile_link((select hash from h where n='U3'), array['eat'])),'gone','deleted account save');
select is(public.remove_profile_link((select hash from h where n='U3')),'gone','deleted account remove');
-- malformed
select is((select outcome from public.save_profile_link('abc', array['eat'])),'gone','malformed save');
select is(public.remove_profile_link('abc'),'gone','malformed remove');
select is((select outcome from public.save_profile_link(null, array['eat'])),'gone','null save');
select is(public.remove_profile_link(null),'gone','null remove');

-- remove filled / waiting
select is(public.create_profile_ask('13131313-0000-0000-0000-000000000002','Fay','fay',(select hash from h where n='F')),'created','ask F');
select is((select outcome from public.save_profile_link((select hash from h where n='F'), array['eat'])),'saved','fill F');
select is(public.remove_profile_link((select hash from h where n='F')),'removed','remove filled');
select is((select count(*)::int from public.account_profiles where user_id='13131313-0000-0000-0000-000000000002' and name_key='fay'),0,'F profile gone');
select is((select count(*)::int from public.profile_links where code_hash=(select hash from h where n='F')),0,'F link gone');
select is((select count(*)::int from public.profile_link_taps t where not exists (select 1 from public.account_profiles p where p.id=t.profile_id)),0,'no orphan taps');
select is(public.remove_profile_link((select hash from h where n='F')),'gone','remove twice');
select is(public.create_profile_ask('13131313-0000-0000-0000-000000000002','Wes','wes',(select hash from h where n='W')),'created','ask W');
select is(public.remove_profile_link((select hash from h where n='W')),'removed','remove waiting');
select is((select count(*)::int from public.account_profiles where user_id='13131313-0000-0000-0000-000000000002' and name_key='wes'),0,'W gone');

-- purge
select is(public.create_profile_ask('13131313-0000-0000-0000-000000000002','Pat','pat',(select hash from h where n='P')),'created','ask P');
update public.profile_links set expires_at=now()-interval '25 hours' where code_hash=(select hash from h where n='P');
insert into public.profile_link_taps (profile_id, created_at) values
  ((select id from public.account_profiles where user_id='13131313-0000-0000-0000-000000000002' and name_key='pat'), now()-interval '2 hours'),
  ((select id from public.account_profiles where user_id='13131313-0000-0000-0000-000000000002' and name_key='pat'), now()-interval '5 minutes');
select cmp_ok(public.purge_profile_links(),'>=',2,'purge count');
select is((select count(*)::int from public.profile_links where code_hash=(select hash from h where n='P')),0,'expired link purged');
select is((select count(*)::int from public.account_profiles where user_id='13131313-0000-0000-0000-000000000002' and name_key='pat'),1,'waiting row remains');
select is((select count(*)::int from public.profile_links where code_hash=(select hash from h where n='A')),0,'A expired link purged too');
select is((select count(*)::int from public.profile_link_taps t join public.account_profiles p on p.id=t.profile_id where p.user_id='13131313-0000-0000-0000-000000000002' and p.name_key='pat'),1,'only recent tap remains');

-- account deletion
select is(public.create_profile_ask('13131313-0000-0000-0000-000000000001','Gus','gus',(select hash from h where n='U3')),'created','ask for deletion');
select is((select outcome from public.save_profile_link((select hash from h where n='U3'), array['eat'])),'saved','fill for deletion');
create temp table del as select id from public.account_profiles where user_id='13131313-0000-0000-0000-000000000001';
delete from auth.users where id='13131313-0000-0000-0000-000000000001';
select is((select count(*)::int from public.account_profiles where id in (select id from del)),0,'profiles deleted');
select is((select count(*)::int from public.profile_links where profile_id in (select id from del)),0,'links deleted');
select is((select count(*)::int from public.profile_link_taps where profile_id in (select id from del)),0,'taps deleted');
select is((select count(*)::int from public.account_profiles where user_id='13131313-0000-0000-0000-000000000002'),1,'U2 untouched');

select * from finish();
rollback;
