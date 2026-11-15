-- llm-call-log: access, constraints, hash expression, retention and the
-- documented delete-by-session statement. Runs as the owner role, like the
-- server. Uses its own fixture ids; never assumes an empty table.
begin;
create extension if not exists pgtap with schema extensions;

select plan(32);

-- Access
select ok((select relrowsecurity from pg_class where oid = 'public.llm_calls'::regclass), 'RLS on llm_calls');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'llm_calls'), 0, 'no policies on llm_calls');
set local role anon;
select throws_ok($$select * from public.llm_calls$$, '42501', null, 'anon cannot select llm_calls');
select throws_ok($$insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values ('ffffffff-0000-0000-0000-000000000099', 'gpt-6-luna', 'ok', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', array['bowling'])$$, '42501', null, 'anon cannot insert llm_calls');
select throws_ok($$update public.llm_calls set outcome = 'ok'$$, '42501', null, 'anon cannot update llm_calls');
select throws_ok($$delete from public.llm_calls$$, '42501', null, 'anon cannot delete llm_calls');
select throws_ok($$select public.purge_old_llm_calls()$$, '42501', null, 'anon cannot purge function llm_calls');
reset role;
set local role authenticated;
select throws_ok($$select * from public.llm_calls$$, '42501', null, 'authenticated cannot select llm_calls');
select throws_ok($$insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values ('ffffffff-0000-0000-0000-000000000099', 'gpt-6-luna', 'ok', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', array['bowling'])$$, '42501', null, 'authenticated cannot insert llm_calls');
select throws_ok($$update public.llm_calls set outcome = 'ok'$$, '42501', null, 'authenticated cannot update llm_calls');
select throws_ok($$delete from public.llm_calls$$, '42501', null, 'authenticated cannot delete llm_calls');
select throws_ok($$select public.purge_old_llm_calls()$$, '42501', null, 'authenticated cannot purge function llm_calls');
reset role;

-- Schema
select columns_are('public', 'llm_calls', array['id','created_at','model','outcome','latency_ms','session_hash','request','response','chosen_slugs'],
  'llm_calls holds no session id, code, participant, chips, IP or user agent (R5)');
select is((select count(*)::int from pg_constraint where conrelid = 'public.llm_calls'::regclass and contype = 'f'), 0,
  'no foreign keys: rows outlive sessions (R11)');
select has_index('public', 'llm_calls', 'llm_calls_created_at_idx', 'index on created_at');
select has_index('public', 'llm_calls', 'llm_calls_session_hash_idx', 'index on session_hash');

-- Constraints
select lives_ok($$insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values
  ('ffffffff-0000-0000-0000-000000000001', 'gpt-6-luna', 'ok', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', array['bowling']),
  ('ffffffff-0000-0000-0000-000000000002', 'gpt-6-luna', 'timeout', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, null, null),
  ('ffffffff-0000-0000-0000-000000000003', 'gpt-6-luna', 'network', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, null, null),
  ('ffffffff-0000-0000-0000-000000000004', 'gpt-6-luna', 'rate_limit', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', null),
  ('ffffffff-0000-0000-0000-000000000005', 'gpt-6-luna', 'quota', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', null),
  ('ffffffff-0000-0000-0000-000000000006', 'gpt-6-luna', 'auth', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', null),
  ('ffffffff-0000-0000-0000-000000000007', 'gpt-6-luna', 'server_error', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', null),
  ('ffffffff-0000-0000-0000-000000000008', 'gpt-6-luna', 'http_error', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', null),
  ('ffffffff-0000-0000-0000-000000000009', 'gpt-6-luna', 'invalid_response', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', null),
  ('ffffffff-0000-0000-0000-000000000010', 'gpt-6-luna', 'refusal', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', null),
  ('ffffffff-0000-0000-0000-000000000011', 'gpt-6-luna', 'truncated', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', null),
  ('ffffffff-0000-0000-0000-000000000012', 'gpt-6-luna', 'empty', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', null)$$, 'every spec outcome is accepted');
select throws_ok($$insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values ('ffffffff-0000-0000-0000-000000000050', 'gpt-6-luna', 'no_key', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', null)$$, '23514', null, 'no_key never makes a row');
select throws_ok($$insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values ('ffffffff-0000-0000-0000-000000000051', 'gpt-6-luna', 'other', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', null)$$, '23514', null, 'outcome other is rejected');
select throws_ok($$insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values ('ffffffff-0000-0000-0000-000000000052', 'gpt-6-luna', 'ok', -1, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', array['bowling'])$$, '23514', null, 'negative latency is rejected');
select throws_ok($$insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values ('ffffffff-0000-0000-0000-000000000053', 'gpt-6-luna', 'ok', 100, 'CCA577DB39FB7E1EDEB8DA659B7804B096114F674FEC90C1FE98C6638ECBEF0E', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', array['bowling'])$$, '23514', null, 'uppercase hash is rejected');
select throws_ok($$insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values ('ffffffff-0000-0000-0000-000000000054', 'gpt-6-luna', 'ok', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', array['bowling'])$$, '23514', null, '63-char hash is rejected');
select throws_ok($$insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values ('ffffffff-0000-0000-0000-000000000055', 'gpt-6-luna', 'ok', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', null)$$, '23514', null, 'ok without chosen_slugs is rejected');
select throws_ok($$insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values ('ffffffff-0000-0000-0000-000000000056', 'gpt-6-luna', 'timeout', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', array['bowling'])$$, '23514', null, 'non-ok with chosen_slugs is rejected');
select lives_ok($$insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values ('ffffffff-0000-0000-0000-000000000057', 'gpt-6-luna', 'ok', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', '{}')$$, 'an ok call may choose nothing');

-- Hash expression (matches sessionIdHash test vectors)
select is(encode(sha256(convert_to('eeeeeeee-0000-0000-0000-000000000001'::uuid::text, 'UTF8')), 'hex'),
  'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', 'SQL hash expression matches sessionIdHash vector 1');
select is(encode(sha256(convert_to('eeeeeeee-0000-0000-0000-000000000002'::uuid::text, 'UTF8')), 'hex'),
  'e4e13751d62c4c004b8bb650139bbd13f9c02675f39c45bdf75966c7c2269155', 'SQL hash expression matches sessionIdHash vector 2');

-- Retention
insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs, created_at) values
  ('ffffffff-0000-0000-0000-000000000060', 'gpt-6-luna', 'ok', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', array['bowling'], now() - interval '29 days 23 hours'),
  ('ffffffff-0000-0000-0000-000000000061', 'gpt-6-luna', 'ok', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', array['bowling'], now() - interval '30 days 1 hour');
select public.purge_old_llm_calls();
select is((select count(*)::int from public.llm_calls where id = 'ffffffff-0000-0000-0000-000000000060'), 1, '29d23h row kept');
select is((select count(*)::int from public.llm_calls where id = 'ffffffff-0000-0000-0000-000000000061'), 0, '30d1h row purged');

-- Session deletion leaves rows
insert into public.sessions (id, code, deck) values ('eeeeeeee-0000-0000-0000-000000000001', 'LlmLogTest0001', null);
insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values
  ('ffffffff-0000-0000-0000-000000000062', 'gpt-6-luna', 'ok', 100, encode(sha256(convert_to('eeeeeeee-0000-0000-0000-000000000001', 'UTF8')), 'hex'), '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', array['bowling']);
delete from public.sessions where id = 'eeeeeeee-0000-0000-0000-000000000001';
select is((select count(*)::int from public.llm_calls where id = 'ffffffff-0000-0000-0000-000000000062'), 1, 'deleting the session leaves its log rows (R11)');

-- Delete by session (documented owner statement)
insert into public.llm_calls (id, model, outcome, latency_ms, session_hash, request, response, chosen_slugs) values
  ('ffffffff-0000-0000-0000-000000000063', 'gpt-6-luna', 'ok', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', array['bowling']),
  ('ffffffff-0000-0000-0000-000000000064', 'gpt-6-luna', 'ok', 100, 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', array['bowling']),
  ('ffffffff-0000-0000-0000-000000000065', 'gpt-6-luna', 'ok', 100, 'e4e13751d62c4c004b8bb650139bbd13f9c02675f39c45bdf75966c7c2269155', '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb, '{}', array['bowling']);
delete from llm_calls where session_hash = encode(sha256(convert_to('eeeeeeee-0000-0000-0000-000000000001', 'UTF8')), 'hex');
select is((select count(*)::int from public.llm_calls where id in ('ffffffff-0000-0000-0000-000000000062', 'ffffffff-0000-0000-0000-000000000063', 'ffffffff-0000-0000-0000-000000000064')), 0, 'S1''s rows are gone');
select is((select count(*)::int from public.llm_calls where id = 'ffffffff-0000-0000-0000-000000000065'), 1, 'S2''s row remains');

select * from finish();
rollback;
