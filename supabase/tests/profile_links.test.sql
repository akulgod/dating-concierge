-- shared-link-profiles: link rows, links, taps and holder functions. Runs as postgres.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, instance_id, aud, role, email, is_anonymous, is_sso_user, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select ('12121212-0000-0000-0000-00000000000' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  'pl0' || n || '@example.invalid', false, false, '{}', '{}', now(), now()
from generate_series(1, 4) n;

select has_table('public','profile_links','profile_links exists');
select has_table('public','profile_link_taps','profile_link_taps exists');
select is(array(select column_name::text from information_schema.columns where table_schema='public' and table_name='profile_links' order by 1), array['code_hash','created_at','expires_at','profile_id'], 'links columns');
select is(array(select column_name::text from information_schema.columns where table_schema='public' and table_name='profile_link_taps' order by 1), array['created_at','id','profile_id'], 'taps columns');
select is((select confdeltype::text from pg_constraint where conrelid='public.profile_links'::regclass and contype='f' and confrelid='public.account_profiles'::regclass),'c','profile_links FK cascades');
select is((select relrowsecurity from pg_class where oid='public.profile_links'::regclass), true, 'profile_links RLS on');
select is((select count(*)::int from pg_policies where schemaname='public' and tablename='profile_links'),0,'profile_links no policies');
select is((select confdeltype::text from pg_constraint where conrelid='public.profile_link_taps'::regclass and contype='f' and confrelid='public.account_profiles'::regclass),'c','profile_link_taps FK cascades');
select is((select relrowsecurity from pg_class where oid='public.profile_link_taps'::regclass), true, 'profile_link_taps RLS on');
select is((select count(*)::int from pg_policies where schemaname='public' and tablename='profile_link_taps'),0,'profile_link_taps no policies');
set local role anon;
select throws_ok($$select * from public.profile_links$$,'42501');
select throws_ok($$delete from public.profile_links$$,'42501');
select throws_ok($$select * from public.profile_link_taps$$,'42501');
select throws_ok($$delete from public.profile_link_taps$$,'42501');
select throws_ok($$insert into public.profile_links (profile_id, code_hash, expires_at) values (gen_random_uuid(), repeat('a',64), now())$$,'42501');
select throws_ok($$insert into public.profile_link_taps (profile_id) values (gen_random_uuid())$$,'42501');
select throws_ok($$select * from public.list_account_profiles('12121212-0000-0000-0000-000000000001')$$,'42501');
select throws_ok($$select public.create_profile_ask('12121212-0000-0000-0000-000000000001', 'A', 'a', encode(sha256(convert_to('x','UTF8')),'hex'))$$,'42501');
select throws_ok($$select public.renew_profile_link('12121212-0000-0000-0000-000000000001', gen_random_uuid(), encode(sha256(convert_to('x','UTF8')),'hex'))$$,'42501');
select throws_ok($$select public.stop_profile_link('12121212-0000-0000-0000-000000000001', gen_random_uuid())$$,'42501');
select throws_ok($$select public.rename_account_profile('12121212-0000-0000-0000-000000000001', gen_random_uuid(), 'A', 'a')$$,'42501');
reset role;
set local role authenticated;
select throws_ok($$select * from public.profile_links$$,'42501');
select throws_ok($$delete from public.profile_links$$,'42501');
select throws_ok($$select * from public.profile_link_taps$$,'42501');
select throws_ok($$delete from public.profile_link_taps$$,'42501');
select throws_ok($$insert into public.profile_links (profile_id, code_hash, expires_at) values (gen_random_uuid(), repeat('a',64), now())$$,'42501');
select throws_ok($$insert into public.profile_link_taps (profile_id) values (gen_random_uuid())$$,'42501');
select throws_ok($$select * from public.list_account_profiles('12121212-0000-0000-0000-000000000001')$$,'42501');
select throws_ok($$select public.create_profile_ask('12121212-0000-0000-0000-000000000001', 'A', 'a', encode(sha256(convert_to('x','UTF8')),'hex'))$$,'42501');
select throws_ok($$select public.renew_profile_link('12121212-0000-0000-0000-000000000001', gen_random_uuid(), encode(sha256(convert_to('x','UTF8')),'hex'))$$,'42501');
select throws_ok($$select public.stop_profile_link('12121212-0000-0000-0000-000000000001', gen_random_uuid())$$,'42501');
select throws_ok($$select public.rename_account_profile('12121212-0000-0000-0000-000000000001', gen_random_uuid(), 'A', 'a')$$,'42501');
reset role;
select is(has_function_privilege('service_role','public.list_account_profiles(uuid)','execute'),true,'service_role can execute list_account_profiles(uuid)');
select is(has_function_privilege('service_role','public.create_profile_ask(uuid, text, text, text)','execute'),true,'service_role can execute create_profile_ask(uuid, text, text, text)');
select is(has_function_privilege('service_role','public.renew_profile_link(uuid, uuid, text)','execute'),true,'service_role can execute renew_profile_link(uuid, uuid, text)');
select is(has_function_privilege('service_role','public.stop_profile_link(uuid, uuid)','execute'),true,'service_role can execute stop_profile_link(uuid, uuid)');
select is(has_function_privilege('service_role','public.rename_account_profile(uuid, uuid, text, text)','execute'),true,'service_role can execute rename_account_profile(uuid, uuid, text, text)');

select is(public.create_profile_ask('12121212-0000-0000-0000-000000000001','Sam','sam',encode(sha256(convert_to('code-a','UTF8')),'hex')),'created','ask created');
select is((select kind||'|'||source||'|'||(interests is null)::text from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy')),'friend|link|true','ask row shape');
select is((select count(*)::int from public.profile_links l join public.account_profiles p on p.id=l.profile_id where p.user_id='12121212-0000-0000-0000-000000000001'),1,'one link row');
select is((select code_hash from public.profile_links l join public.account_profiles p on p.id=l.profile_id where p.user_id='12121212-0000-0000-0000-000000000001'),encode(sha256(convert_to('code-a','UTF8')),'hex'),'hash stored');
select ok((select abs(extract(epoch from l.expires_at - (now() + interval '30 days'))) < 5 from public.profile_links l join public.account_profiles p on p.id=l.profile_id where p.user_id='12121212-0000-0000-0000-000000000001'),'30 day expiry');
select is((select count(*)::int from public.account_profiles p left join public.profile_links l on l.profile_id=p.id where p.user_id='12121212-0000-0000-0000-000000000001' and (p::text like '%code-a%' or l::text like '%code-a%')),0,'raw code not stored');
select throws_ok($$select public.create_profile_ask('12121212-0000-0000-0000-000000000001','Bad','bad','xyz')$$,'22023');
select throws_ok($$select public.create_profile_ask(null,'Bad','bad',encode(sha256(convert_to('code-a','UTF8')),'hex'))$$,'22023');
select throws_ok($$select public.create_profile_ask('12121212-0000-0000-0000-000000000001','Bad','bad',null)$$,'22023');

select is(public.create_profile_ask('12121212-0000-0000-0000-000000000001','SAM','sam',encode(sha256(convert_to('code-b','UTF8')),'hex')),'duplicate','ask duplicate');
select is((select count(*)::int from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and kind='friend' and name_key in ('sam','sammy')),1,'still one sam');
select is(public.create_account_profile('12121212-0000-0000-0000-000000000001','friend','sam','sam',array['eat']),'duplicate','ask blocks hand-made friend');
select is(public.create_account_profile('12121212-0000-0000-0000-000000000001','friend','Alex','alex',array['eat']),'created','alex created');
select is(public.create_profile_ask('12121212-0000-0000-0000-000000000001','alex','alex',encode(sha256(convert_to('code-c','UTF8')),'hex')),'duplicate','friend blocks ask');
select throws_ok($$select public.create_profile_ask('12121212-0000-0000-0000-000000000001','sam@x.io','samx',encode(sha256(convert_to('code-c','UTF8')),'hex'))$$,'23514');
select throws_ok($$select public.create_profile_ask('12121212-0000-0000-0000-000000000001','Sam 0712345','samn',encode(sha256(convert_to('code-c','UTF8')),'hex'))$$,'23514');
select throws_ok($$select public.create_profile_ask('12121212-0000-0000-0000-000000000001',repeat('a',31),'long',encode(sha256(convert_to('code-c','UTF8')),'hex'))$$,'23514');
select is(public.create_profile_ask('12121212-0000-0000-0000-000000000001','Zoë','zoë',encode(sha256(convert_to('code-c','UTF8')),'hex')),'created','non-ascii ask');


select lives_ok($$select public.create_profile_ask('12121212-0000-0000-0000-000000000002','p'||n,'p'||n,encode(sha256(convert_to('u2-'||n,'UTF8')),'hex')) from generate_series(1,5) n$$,'5 asks');
select is(public.create_profile_ask('12121212-0000-0000-0000-000000000002','p6','p6',encode(sha256(convert_to('u2-6','UTF8')),'hex')),'waiting_limit','6th ask');
select is((select count(*)::int from public.account_profiles where user_id='12121212-0000-0000-0000-000000000002' and true),5,'U2 still 5');
select lives_ok($$select public.create_account_profile('12121212-0000-0000-0000-000000000003','friend','f'||n,'f'||n,array['eat']) from generate_series(1,19) n$$,'19 friends');
select is(public.create_profile_ask('12121212-0000-0000-0000-000000000003','ask','ask',encode(sha256(convert_to('u3','UTF8')),'hex')),'created','20th via ask');
select is(public.create_profile_ask('12121212-0000-0000-0000-000000000003','ask2','ask2',encode(sha256(convert_to('u3b','UTF8')),'hex')),'limit','ask over limit');
select is(public.create_account_profile('12121212-0000-0000-0000-000000000003','friend','f20','f20',array['eat']),'limit','friend over limit');
select is((select count(*)::int from public.account_profiles where user_id='12121212-0000-0000-0000-000000000003' and kind='friend'),20,'U3 20 friends');
select throws_ok($$select public.create_account_profile('12121212-0000-0000-0000-000000000004','friend','N','n',null)$$,'23514');
select throws_ok($$insert into public.account_profiles (user_id,kind,name,name_key,interests,source) values ('12121212-0000-0000-0000-000000000004','group','G','g',null,'link')$$,'23514');


select is((select count(*)::int from public.list_account_profiles('12121212-0000-0000-0000-000000000001')),(select count(*)::int from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and true),'list only U1 rows');
select is((select pg_get_function_result('public.list_account_profiles(uuid)'::regprocedure)),'TABLE(id uuid, kind text, name text, interests text[], source text, link_valid boolean)','list columns');
select is((select link_valid from public.list_account_profiles('12121212-0000-0000-0000-000000000001') where name='Sam'),true,'link valid');
update public.profile_links set expires_at=now()-interval '1 minute' where profile_id=(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy'));
select is((select link_valid from public.list_account_profiles('12121212-0000-0000-0000-000000000001') where name='Sam'),false,'link expired');
update public.profile_links set expires_at=now()+interval '30 days' where profile_id=(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy'));


insert into public.profile_link_taps (profile_id) select (select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy')) from generate_series(1,2);
select is(public.renew_profile_link('12121212-0000-0000-0000-000000000001',(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy')),encode(sha256(convert_to('code-d','UTF8')),'hex')),'renewed','renew');
select is((select count(*)::int from public.profile_links where code_hash=encode(sha256(convert_to('code-a','UTF8')),'hex')),0,'old hash gone');
select is((select code_hash from public.profile_links where profile_id=(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy'))),encode(sha256(convert_to('code-d','UTF8')),'hex'),'new hash');
select is((select count(*)::int from public.profile_link_taps where profile_id=(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy'))),0,'taps reset');
select is(public.renew_profile_link('12121212-0000-0000-0000-000000000002',(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy')),encode(sha256(convert_to('code-e','UTF8')),'hex')),'not_found','renew other account');
select is((select code_hash from public.profile_links where profile_id=(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy'))),encode(sha256(convert_to('code-d','UTF8')),'hex'),'hash unchanged');
select is(public.renew_profile_link('12121212-0000-0000-0000-000000000001',gen_random_uuid(),encode(sha256(convert_to('code-e','UTF8')),'hex')),'not_found','renew random');
select is(public.renew_profile_link('12121212-0000-0000-0000-000000000001',(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key='alex'),encode(sha256(convert_to('code-e','UTF8')),'hex')),'not_found','renew holder row');
select throws_ok($$select public.renew_profile_link('12121212-0000-0000-0000-000000000001',gen_random_uuid(),'xyz')$$,'22023');
select throws_ok($$select public.renew_profile_link(null,gen_random_uuid(),encode(sha256(convert_to('code-e','UTF8')),'hex'))$$,'22023');
select is(public.stop_profile_link('12121212-0000-0000-0000-000000000002',(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy'))),'not_found','stop other account');
select is((select count(*)::int from public.profile_links where profile_id=(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy'))),1,'link still there');
select throws_ok($$select public.stop_profile_link(null,gen_random_uuid())$$,'22023');
select is(public.stop_profile_link('12121212-0000-0000-0000-000000000001',(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy'))),'stopped','stop');
select is((select count(*)::int from public.profile_links where profile_id=(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy'))),0,'link gone');
select is((select count(*)::int from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy')),1,'profile remains');
select is(public.stop_profile_link('12121212-0000-0000-0000-000000000001',(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy'))),'stopped','stop again');


select is(public.rename_account_profile('12121212-0000-0000-0000-000000000001',(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy')),'Sammy','sammy'),'not_found','rename waiting');
update public.account_profiles set interests=array['eat','games'] where id=(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy'));
select is(public.rename_account_profile('12121212-0000-0000-0000-000000000001',(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy')),'Sammy','sammy'),'renamed','rename filled');
select is((select name||'|'||interests::text from public.account_profiles where id=(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy'))),'Sammy|{eat,games}','name changed, interests kept');
select is(public.rename_account_profile('12121212-0000-0000-0000-000000000001',(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy')),'Alex','alex'),'duplicate','rename duplicate');
select is(public.rename_account_profile('12121212-0000-0000-0000-000000000002',(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy')),'Z','z'),'not_found','rename other account');
select is((select name from public.account_profiles where id=(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy'))),'Sammy','name unchanged');
select throws_ok($$select public.rename_account_profile(null,gen_random_uuid(),'Z','z')$$,'22023');
select is(public.update_account_profile('12121212-0000-0000-0000-000000000001',(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy')),'Sammy','sammy',array['parks']),'not_found','holder cannot edit link row');
select is((select interests::text from public.account_profiles where id=(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy'))),'{eat,games}','interests unchanged');
select is(public.update_account_profile('12121212-0000-0000-0000-000000000001',(select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key='alex'),'Alex','alex',array['parks']),'updated','holder row still updates');


create temp table ids as select (select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key in ('sam','sammy')) as sam, (select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and name_key='zoë') as zoe;
select is(public.renew_profile_link('12121212-0000-0000-0000-000000000001',(select sam from ids),encode(sha256(convert_to('code-e','UTF8')),'hex')),'renewed','relink');
insert into public.profile_link_taps (profile_id) select sam from ids;
delete from public.account_profiles where id=(select sam from ids);
select is((select count(*)::int from public.profile_links where profile_id=(select sam from ids)),0,'delete cascades links');
select is((select count(*)::int from public.profile_link_taps where profile_id=(select sam from ids)),0,'delete cascades taps');
insert into public.profile_link_taps (profile_id) select zoe from ids;
create temp table u1ids as select id from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001';
delete from auth.users where id='12121212-0000-0000-0000-000000000001';
select is((select count(*)::int from public.account_profiles where user_id='12121212-0000-0000-0000-000000000001' and true),0,'account deletion removes profiles');
select is((select count(*)::int from public.profile_links where profile_id in (select id from u1ids)),0,'account deletion removes links');
select is((select count(*)::int from public.profile_link_taps where profile_id in (select id from u1ids)),0,'account deletion removes taps');
select is((select count(*)::int from public.account_profiles where user_id='12121212-0000-0000-0000-000000000002' and true),5,'U2 profiles untouched');
select is((select count(*)::int from public.profile_links l join public.account_profiles p on p.id=l.profile_id where p.user_id='12121212-0000-0000-0000-000000000002'),5,'U2 links untouched');
select * from finish();
rollback;
