# T02: Schema: saved plans and snapshot

Feature: my-plans
Status: done
Model: sonnet
Depends on: T01
Covers: AT13 (DB), AT14 (DB), AT18, AT21, AT22, AT26 (DB), AT27 (seat link), AT28 (match requests), AT29 (DB), AT30, AT31

## Goal
A migration adds the account-owned `saved_plans` table (seat link, setup copy, snapshot matches), the Show-matches limit table, and the functions that redeem a save code, record final matches and enforce the limit; the purge also clears old match-request rows.

## Context to read first
- `CLAUDE.md` (Conventions; "Tables tied to an account use `user_id uuid not null references auth.users(id) on delete cascade` and no email/name column")
- T01's migration (`plan_handoffs`, `purge_plan_handoffs`)
- `supabase/migrations/20261124074952_my_interests.sql` (account table + shape helper + grants)
- `supabase/migrations/20261121133256_plan_setup.sql`, `…_planner_day.sql` (setup columns and constraints copied below)
- `supabase/migrations/20261116164538_real_places.sql` (`pool_cards.kind` values)
- `supabase/tests/account_interests.test.sql` (inserting `auth.users` fixtures; cascade check)

## Design (copied from plan.md)
Create with `npx supabase migration new my_plans_saved`.
```sql
plan_match_ids_ok(a text[]) returns boolean  -- language sql immutable security invoker set search_path = ''
  -- true when a is empty, or 1-D with ≤ 30 items, each non-null and ~ '^[A-Za-z0-9_-]{1,300}$'
  -- (array_ndims('{}') is null: coalesce so the empty array is true)

saved_plans (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  participant_id uuid unique references participants(id) on delete set null,
  saved_at       timestamptz not null default now(),
  occasion   text check (occasion in ('date','night_out','birthday','solo','family','hanging_out')),
  time_block text check (time_block in ('brunch','afternoon','dinner','night','late','custom')),
  time_start smallint check (time_start between 0 and 1410 and time_start % 30 = 0),
  time_end   smallint check (time_end   between 0 and 1410 and time_end   % 30 = 0),
  plan_day   date,
  group_size smallint not null check (group_size between 1 and 6),
  match_source text check (match_source in ('catalogue','places')),
  match_ids    text[] check (match_ids is null or public.plan_match_ids_ok(match_ids)),
  match_kinds  text[] check (match_kinds is null or match_kinds <@ array['restaurant','bar','cafe','bowling_alley','arcade','escape_room','park','museum']::text[]),
  check (num_nulls(time_block, time_start, time_end) in (0, 3)),
  check ((match_source is null and match_ids is null and match_kinds is null)
      or (match_source = 'catalogue' and match_ids is not null and match_kinds is null)
      or (match_source = 'places' and match_ids is not null and match_kinds is not null
          and cardinality(match_kinds) = cardinality(match_ids)))
)  -- index: (user_id, saved_at desc)
plan_match_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
)  -- index: (user_id, created_at)
```
Both tables: RLS on, no policies, `revoke all … from anon, authenticated`. Table comment on `saved_plans`: account-owned; no email, name, area text, Google content other than place IDs, counts, swipes, picks or other participants. `match_ids` null = results not final; `'{}'` = no match.

Functions (all `security invoker set search_path = ''`, `revoke execute from public, anon, authenticated`, `grant execute to service_role`; validation failures raise `22023`):
- `redeem_plan_save(p_code_hash text, p_user uuid) returns table(result text, session_id uuid)`; `result` ∈ `'saved' | 'already' | 'invalid'`:
  1. Validate (hash regex `^[0-9a-f]{64}$`, user not null).
  2. `delete from plan_handoffs where code_hash = p_code_hash and kind = 'save' and created_at > now() - interval '10 minutes' returning participant_id` → none → `('invalid', null)`. The code is used up even when later steps refuse.
  3. Read that participant's session (`s.id, s.expires_at, s.occasion, s.time_block, s.time_start, s.time_end, s.plan_day, s.group_size`); `s.expires_at <= now()` → `('invalid', null)`.
  4. `select user_id from saved_plans where participant_id = v_pid for update`: found → `('already', s.id)` when it equals `p_user`, else `('invalid', null)`.
  5. Insert `(user_id, participant_id, occasion, time_block, time_start, time_end, plan_day, group_size)` from the session `on conflict (participant_id) do nothing returning id`; nothing inserted (a race) → re-read the owner and answer as step 4. Otherwise `('saved', s.id)`.
- `plan_snapshot_pending(p_session uuid) returns boolean`: `exists (select 1 from saved_plans sp join participants p on p.id = sp.participant_id where p.session_id = p_session and sp.match_ids is null)`.
- `record_plan_matches(p_session uuid, p_source text, p_ids text[], p_kinds text[]) returns integer`: `update saved_plans sp set match_source = p_source, match_ids = p_ids, match_kinds = p_kinds from participants p where sp.participant_id = p.id and p.session_id = p_session and sp.match_ids is null`; return the row count. (Constraints validate the shape.)
- `begin_plan_match_request(p_user uuid) returns boolean`: `pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text, 0))`; rows for `p_user` with `created_at > now() - interval '1 hour'` `>= 20` → `false`; else insert one row and return `true`.
- `create or replace function purge_plan_handoffs()`: T01's body plus `delete from plan_match_requests where created_at <= now() - interval '1 hour'`, still returning the total.

## Files
- Create: `supabase/migrations/<timestamp>_my_plans_saved.sql`, `supabase/tests/my_plans_saved.test.sql`
- Modify: `src/lib/database.types.ts` (regenerated)

## Steps
1. Write the pgTAP file; see it fail.
2. Write the migration; `npx supabase migration up`; `npm run db:test`.
3. `npm run db:types`; `npm run check`; `npm test`.

## Tests
`supabase/tests/my_plans_saved.test.sql` (own ids; two `auth.users` fixtures A and B inserted as in `account_interests.test.sql`; a live pair session with seats S1, S2, an expired session with seat S3 (`expires_at` in the past needs `created_at` earlier too); save codes created with `begin_plan_save`):
- "only the allowed columns": `information_schema.columns` for `saved_plans` ordered = `group_size, id, match_ids, match_kinds, match_source, occasion, participant_id, plan_day, saved_at, time_block, time_end, time_start, user_id`; for `plan_match_requests` = `created_at, id, user_id`.
- FK `user_id` → `auth.users` is cascade (`confdeltype = 'c'`) on both tables; FK `participant_id` is set null (`'n'`); `participant_id` unique.
- RLS on, zero policies; `anon` and `authenticated` get `42501` on the tables and on every new function; `service_role` has execute.
- "save, signed in": code for S1 → `redeem_plan_save(hash, A)` = `('saved', session)`; one row with A, S1 and the session's occasion, time and day copied; `match_ids` null; the code row is gone.
- "replay is refused": the same hash again → `('invalid', null)`; still one row.
- "ten-minute boundary": a code whose `created_at` is set to `now() - interval '9 minutes 59 seconds'` → `'saved'`; another (for S2) at `now() - interval '10 minutes 1 second'` → `'invalid'` and no row for S2.
- "already in this account": a new code for S1, redeemed by A → `('already', session)`; still one row.
- "another account can't take the seat": a new code for S1, redeemed by B → `('invalid', null)`; the row still belongs to A; B has zero rows.
- "an ended session saves nothing": a code for S3 → `('invalid', null)`.
- "pending, then recorded once": `plan_snapshot_pending(session)` true; `record_plan_matches(session, 'catalogue', array[<uuid1>, <uuid2>], null)` returns 1; pending false; a second call with other ids returns 0 and the first ids remain in order.
- "places snapshot shape": a places row accepts `('places', array['ChIJa','ChIJb'], array['bar','park'])`; mismatched kinds length → `23514`; `'catalogue'` with kinds → `23514`; an id with a space → `23514`; 31 ids → `23514`; empty arrays with `'catalogue'` are accepted (no match).
- "match requests: twenty an hour": 20 calls for A → `true`; the 21st → `false`; B → `true`; rows older than an hour (update `created_at`) stop counting.
- "purge clears old match requests": a request row at `now() - interval '61 minutes'` is removed by `purge_plan_handoffs()`; a recent one stays.
- "deleting the session keeps the saved plan": delete the live session → A's row remains with `participant_id` null and its snapshot unchanged; `purge_plan_handoffs()` doesn't touch it.
- "deleting the account removes its plans and nothing else": delete auth user A → zero `saved_plans` and `plan_match_requests` rows for A; the other session, its participants and swipes are unchanged (count before/after); B's rows unchanged.

## Done when
- [ ] `npm run check` passes
- [ ] `npm run db:test` passes
- [ ] `npm test` passes
- [ ] `src/lib/database.types.ts` regenerated and committed
- [ ] One commit on the feature branch: `T02: Schema: saved plans and snapshot`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- TypeScript data layer (T05, T08). The move functions and `moved_tokens` (T14).

## Notes / blocked reason
- Migration: `supabase/migrations/20261127170000_my_plans_saved.sql`.
- Deviation: the id regex is `^[A-Za-z0-9_-]{1,255}$`, not `{1,300}`: Postgres rejects repetition counts above 255 ("invalid repetition count(s)"). Place IDs are far shorter. T03 core rules should use the same 255 bound.
- Files touched outside the list: `supabase/tests/accounts.test.sql` (the "only account-owned tables reference auth.users" and "no account columns" checks now also allow `saved_plans` and `plan_match_requests`) and `supabase/tests/planner_day.test.sql` (`plan_day` now lives on `sessions` and `saved_plans`, so the column count is 2).
- The test replaces bare `begin_plan_save` calls with `do` blocks because a bare `select` prints `ok`, which pgTAP's runner reads as a test line.
