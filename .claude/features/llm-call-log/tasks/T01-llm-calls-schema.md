# T01: `llm_calls` table, purge function, pgTAP, types

Feature: llm-call-log
Status: done
Model: sonnet
Depends on: none
Covers: AT5 (schema part), AT13, AT15 (rule), AT24 (SQL side), AT25

## Goal
A migration creates `public.llm_calls` (deny-all RLS, no FKs) and `public.purge_old_llm_calls()` (30-day retention). A pgTAP test proves access, constraints, the 30-day boundary, the SQL hash expression and the documented delete-by-session statement. `src/lib/database.types.ts` is regenerated.

## Context to read first
- `CLAUDE.md` (Conventions, Database commands, Cloud sessions → Database)
- `.claude/features/llm-call-log/spec.md` (R2, R5, R10, R11, R16, R17; *Session lookup and deletion*)
- `supabase/migrations/20261112134847_preferences_picks.sql` (style: header comment, RLS, revoke, helper function with `set search_path = ''` and revoke)
- `supabase/tests/picks.test.sql` and `supabase/tests/rls.test.sql` (pgTAP style: own fixture ids, `throws_ok … '42501'`, `columns_are`)

## Design (copied from plan.md)
Create with `npx supabase migration new llm_calls`. The file contents are exactly:
```sql
-- llm-call-log (.claude/features/llm-call-log/spec.md). PROTOTYPE: stores the
-- preferences free text and OpenAI's raw response for 30 days when
-- LLM_CALL_LOG=on. Knowingly overrides principles 1 and 5 and preferences R8
-- for these rows only. Remove with the feature (see plan.md "Removal").
-- No foreign keys on purpose: rows must outlive their session (R11).
create table public.llm_calls (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  model text not null check (char_length(model) between 1 and 100),
  outcome text not null check (outcome in ('ok', 'timeout', 'network', 'rate_limit', 'quota', 'auth',
    'server_error', 'http_error', 'invalid_response', 'refusal', 'truncated', 'empty')),
  latency_ms integer not null check (latency_ms >= 0),
  -- SHA-256 hex of the session id's canonical text (R16). Never the id, code or a participant.
  session_hash text not null check (session_hash ~ '^[0-9a-f]{64}$'),
  request jsonb not null,           -- the request body as sent (holds the free text)
  response text,                    -- raw body as received; null = no response (timeout, network)
  chosen_slugs text[],              -- ok rows only, as the model returned them
  check ((outcome = 'ok') = (chosen_slugs is not null))
);
create index llm_calls_created_at_idx on public.llm_calls (created_at);
create index llm_calls_session_hash_idx on public.llm_calls (session_hash);
alter table public.llm_calls enable row level security;
revoke all on public.llm_calls from anon, authenticated;

-- 30-day retention (R11), called by scripts/db-cleanup.mjs. Returns rows deleted.
create function public.purge_old_llm_calls() returns integer
  language sql volatile security invoker set search_path = ''
  as $$
    with deleted as (
      delete from public.llm_calls
      where created_at < pg_catalog.now() - interval '30 days'
      returning 1
    )
    select count(*)::integer from deleted
  $$;
revoke execute on function public.purge_old_llm_calls() from public, anon, authenticated;
grant execute on function public.purge_old_llm_calls() to service_role;
```
- Access: RLS on, zero policies, nothing granted to `anon` or `authenticated`. Only service_role (the secret key) can use the table or the function.
- Documented owner statements that the test must run **verbatim** (only the placeholder is filled in):
  - `delete from llm_calls where session_hash = encode(sha256(convert_to('<session-uuid>', 'UTF8')), 'hex');`
  - The hash expression on a real uuid: `encode(sha256(convert_to(id::text, 'UTF8')), 'hex')`.
- Shared test vectors (also used by T02's Vitest test):
  - `eeeeeeee-0000-0000-0000-000000000001` → `cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e`
  - `eeeeeeee-0000-0000-0000-000000000002` → `e4e13751d62c4c004b8bb650139bbd13f9c02675f39c45bdf75966c7c2269155`

## Files
- Create: `supabase/migrations/<timestamp>_llm_calls.sql` (via `npx supabase migration new llm_calls`), `supabase/tests/llm_calls.test.sql`
- Modify: `src/lib/database.types.ts` (regenerated only; never hand-edited)

## Steps
1. Start the local DB if it isn't running (`npx supabase start`, or `scripts/cloud-supabase.sh --db-only` in a cloud session).
2. Write `supabase/tests/llm_calls.test.sql` with the cases below. Run `npm run db:test` and see it fail, because the table doesn't exist.
3. `npx supabase migration new llm_calls`, paste the DDL above, then `npx supabase migration up`. Don't use `db reset`.
4. `npm run db:test` until it's green.
5. `npm run db:types` and commit the regenerated file. It should gain `llm_calls` under Tables and `purge_old_llm_calls` under Functions.
6. `npm run check`, `npm test`.

## Tests
File `supabase/tests/llm_calls.test.sql`.
- Wrap it in `begin; … rollback;` and add `create extension if not exists pgtap with schema extensions;`.
- Set `select plan(N)` to the exact count.
- Fixture ids only. Never count rows outside them.

Fixtures:
- Session hashes:
  - `H1 = 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e'`
  - `H2 = 'e4e13751d62c4c004b8bb650139bbd13f9c02675f39c45bdf75966c7c2269155'`
- Row ids: `'ffffffff-0000-0000-0000-0000000000NN'`.
- A minimal valid row: `model 'gpt-6-luna'`, `outcome 'ok'`, `latency_ms 100`, `session_hash H1`, `request '{"messages":[{"role":"developer","content":"p"},{"role":"user","content":"bowling"}]}'::jsonb`, `response '{}'`, `chosen_slugs array['bowling']`.

Access (AT13):
1. `ok(relrowsecurity)` for `public.llm_calls`: "RLS on llm_calls".
2. `is(count of pg_policies for llm_calls, 0)`: "no policies on llm_calls".
3. As `anon`, each of these `throws_ok(..., '42501', ...)`:
   - `select * from public.llm_calls`;
   - an insert of a valid row;
   - `update public.llm_calls set outcome = 'ok'`;
   - `delete from public.llm_calls`;
   - `select public.purge_old_llm_calls()`.
   That's 5 tests. `reset role` afterwards.
4. The same 5 as `authenticated`.

Schema (AT5):
5. `columns_are('public', 'llm_calls', array['id','created_at','model','outcome','latency_ms','session_hash','request','response','chosen_slugs'])`: "llm_calls holds no session id, code, participant, chips, IP or user agent (R5)".
6. `is(count of pg_constraint where conrelid = 'public.llm_calls'::regclass and contype = 'f', 0)`: "no foreign keys: rows outlive sessions (R11)".
7. `has_index('public', 'llm_calls', 'llm_calls_created_at_idx', ...)` and `has_index('public', 'llm_calls', 'llm_calls_session_hash_idx', ...)`.

Constraints (R2, R3, R4, R16):
8. `lives_ok`: insert 12 rows in one statement, one per outcome.
   - Outcomes: `ok, timeout, network, rate_limit, quota, auth, server_error, http_error, invalid_response, refusal, truncated, empty`.
   - The `ok` row has `chosen_slugs array['bowling']`. The others have `chosen_slugs null`. `timeout` and `network` have `response null`.
   - Message: "every spec outcome is accepted".
9. `throws_ok(... '23514')` for each of these:
   - outcome `'no_key'` ("no_key never makes a row");
   - outcome `'other'`;
   - `latency_ms -1`;
   - `session_hash upper(H1)`;
   - `session_hash left(H1, 63)`;
   - `outcome 'ok'` with `chosen_slugs null`;
   - `outcome 'timeout'` with `chosen_slugs array['bowling']`.
10. `lives_ok`: an `ok` row with `chosen_slugs '{}'` ("an ok call may choose nothing").

Hash (AT24, SQL side):
11. `is(encode(sha256(convert_to('eeeeeeee-0000-0000-0000-000000000001'::uuid::text, 'UTF8')), 'hex'), 'cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e', 'SQL hash expression matches sessionIdHash vector 1')`. Do the same for vector 2 → `e4e1…9155`.

Retention (AT15):
12. Insert row A with `created_at = now() - interval '29 days 23 hours'` and row B with `created_at = now() - interval '30 days 1 hour'` (fixture ids).
    - Run `select public.purge_old_llm_calls()`.
    - `is(count where id = A, 1)`: "29d23h row kept".
    - `is(count where id = B, 0)`: "30d1h row purged".
13. Session deletion has no effect on rows:
    - Insert `public.sessions (id, code, deck)` values `('eeeeeeee-0000-0000-0000-000000000001', 'LlmLogTest0001', null)` and an `llm_calls` row C with `session_hash = encode(sha256(convert_to('eeeeeeee-0000-0000-0000-000000000001', 'UTF8')), 'hex')`.
    - `delete from public.sessions where id = 'eeeeeeee-0000-0000-0000-000000000001'`.
    - `is(count where id = C, 1)`: "deleting the session leaves its log rows (R11)".

Delete by session (AT25):
14. Insert rows D1, D2 with hash H1 and E1 with hash H2 (fixture ids, `created_at` default).
    - Run the documented statement verbatim with `'eeeeeeee-0000-0000-0000-000000000001'` as `<session-uuid>`.
    - `is(count where id in (D1, D2, C), 0)`: "S1's rows are gone". This includes C from step 13, which also has hash H1. Put this step after 13.
    - `is(count where id = E1, 1)`: "S2's row remains".

## Done when
- [ ] `npm run check` passes
- [ ] `npm run db:test` passes (all pgTAP files, not just the new one)
- [ ] `npm run db:types` produces no further diff (`git diff --exit-code src/lib/database.types.ts` after a re-run)
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T01: llm_calls table, purge function, pgTAP, types`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any TypeScript that writes rows (T05) or the cleanup script (T06).
- `npx supabase db push` to the hosted project. That's a deploy step the user does before merge.
- Editing any applied migration.

## Notes / blocked reason
Migration is `20261115072653_llm_calls.sql`, verbatim from the design. pgTAP plan is 32 tests. All 4 pgTAP files pass (88 tests). `npm run check` first failed because `@vercel/analytics` was missing from node_modules (environment); `npm ci` fixed it, no repo change. Hosted `db push` not done (deploy step).
