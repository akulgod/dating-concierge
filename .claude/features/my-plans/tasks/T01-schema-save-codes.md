# T01: Schema: save codes and tap limits

Feature: my-plans
Status: done
Model: sonnet
Depends on: none
Covers: AT23 (DB), AT28 (save-code part)

## Goal
A migration adds `plan_handoffs` (one-time save and move codes, stored hashed), `plan_handoff_taps` (the per-seat hourly tap limit), `begin_plan_save` and `purge_plan_handoffs`, and the daily cleanup calls the purge.

## Context to read first
- `CLAUDE.md` (Conventions: migrations, RLS, pgTAP, `db:types`; never edit an applied migration; no spec/task IDs in SQL or tests)
- `supabase/migrations/20261122113303_accounts_password_attempts.sql` (pattern: table + RLS + limit function + purge + grants)
- `supabase/migrations/20261122090000_plan_setup_groups.sql` (participants, the row-lock pattern)
- `supabase/tests/password_attempts.test.sql`, `supabase/tests/plan_setup_groups.test.sql` (fixture pattern: own ids, insert sessions with `deck` null)
- `scripts/db-cleanup.mjs`, `src/lib/db/cleanup-script.test.ts`

## Design (copied from plan.md)
Create with `npx supabase migration new my_plans_handoffs`.
```sql
plan_handoffs (
  code_hash      text primary key check (code_hash ~ '^[0-9a-f]{64}$'),   -- SHA-256 hex of the code
  kind           text not null check (kind in ('save','move')),
  participant_id uuid not null references participants(id) on delete cascade,
  created_at     timestamptz not null default now()
)  -- indexes: (participant_id), (created_at)
plan_handoff_taps (                       -- rate-limit record only; purged after 1 hour
  id bigint generated always as identity primary key,
  participant_id uuid not null references participants(id) on delete cascade,
  kind text not null check (kind in ('save','move')),
  created_at timestamptz not null default now()
)  -- index: (participant_id, kind, created_at)
```
Both tables: `enable row level security`, no policies, `revoke all … from anon, authenticated`.

- `begin_plan_save(p_participant uuid, p_code_hash text) returns text` (`'ok' | 'limited'`), `language plpgsql volatile security invoker set search_path = ''`:
  1. `p_participant` null, or `p_code_hash` null or not `^[0-9a-f]{64}$` → `raise exception 'invalid input' using errcode = '22023'`.
  2. `perform 1 from public.participants where id = p_participant for update;` not found → raise 22023. (The row lock serialises taps of one seat.)
  3. If `count(*)` of `plan_handoff_taps` where `participant_id = p_participant and kind = 'save' and created_at > pg_catalog.now() - interval '1 hour'` is `>= 10` → return `'limited'` (nothing inserted).
  4. Insert the tap `(p_participant, 'save')`, insert `(p_code_hash, 'save', p_participant)` into `plan_handoffs`, return `'ok'`.
- `purge_plan_handoffs() returns integer`: delete `plan_handoffs` where (`kind = 'save' and created_at <= now() - interval '10 minutes'`) or (`kind = 'move' and created_at <= now() - interval '60 seconds'`); delete `plan_handoff_taps` where `created_at <= now() - interval '1 hour'`; return the total number of rows deleted.
- Both functions: `revoke execute … from public, anon, authenticated; grant execute … to service_role`.
- A table comment on `plan_handoffs`: one-time codes, hashed; deleted on use, with the seat, or by the daily purge.
- `scripts/db-cleanup.mjs`: after the password-attempt purge, `await db.rpc("purge_plan_handoffs")` with its own `console.error("Plan hand-off purge failed: …")` / `console.log("Deleted N expired plan hand-off row(s).")`, setting `failed = true` on error, like the other purges. Update the header comment's list.

## Files
- Create: `supabase/migrations/<timestamp>_my_plans_handoffs.sql`, `supabase/tests/my_plans_handoffs.test.sql`
- Modify: `scripts/db-cleanup.mjs`, `src/lib/db/cleanup-script.test.ts`, `src/lib/database.types.ts` (regenerated)

## Steps
1. Write the pgTAP file and the cleanup-script test case below; run them and see them fail.
2. Write the migration; `npx supabase migration up`; `npm run db:test`.
3. Update `scripts/db-cleanup.mjs`; `npm run db:types`; `npm run check`; `npm test`.

## Tests
`supabase/tests/my_plans_handoffs.test.sql` (own fixture ids, e.g. `e1e1e1e1-…`; sessions inserted with `deck` null; participant token hashes like `repeat('a', 64)`):
- tables exist; RLS on; zero policies on both; `anon` and `authenticated` get `42501` on select/insert/delete of both tables and on executing both functions; `service_role` has execute on both.
- "a save tap creates one code": `begin_plan_save(seat, hash1)` = `'ok'`; one `plan_handoffs` row `(hash1, 'save', seat)`; one tap row.
- "ten save taps an hour, then limited": nine more distinct hashes → `'ok'`; the 11th → `'limited'`; still 10 code rows and 10 tap rows for that seat.
- "the limit is per seat": another seat of the same session → `'ok'` after the first is limited.
- "taps older than an hour don't count": `update plan_handoff_taps set created_at = now() - interval '61 minutes'` for the seat → next call `'ok'`.
- "bad input is refused": null participant, unknown participant, `'xyz'` hash → `throws_ok(…, '22023')`.
- "a reused code hash is refused": the same hash twice → the second throws `23505` (primary key).
- "purge removes old codes and taps": insert a save code at `now() - interval '10 minutes 1 second'`, one at `now() - interval '9 minutes'`, a move code at `now() - interval '61 seconds'`, one at `now() - interval '30 seconds'`, a tap at `now() - interval '61 minutes'`; `purge_plan_handoffs()` returns 3; the two recent codes remain.
- "codes and taps go with the session": delete the fixture session → zero `plan_handoffs` and `plan_handoff_taps` rows for its participants.

`src/lib/db/cleanup-script.test.ts`: add "purges expired plan hand-offs": the script contains `purge_plan_handoffs`. Existing "never deletes accounts" must still pass.

## Done when
- [ ] `npm run check` passes
- [ ] `npm run db:test` passes (new file and all existing)
- [ ] `npx vitest run src/lib/db/cleanup-script.test.ts` passes; `npm test` passes
- [ ] `src/lib/database.types.ts` regenerated and committed
- [ ] One commit on the feature branch: `T01: Schema: save codes and tap limits`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `saved_plans`, `redeem_plan_save`, the match-request limit (T02); `moved_tokens` and the move functions (T14). No TypeScript callers yet (T06).

## Notes / blocked reason
Purge test asserts the purge count with >= 3 (not exactly 3) so rows from other data cannot break it; the two recent codes are checked exactly. No files outside the list.
