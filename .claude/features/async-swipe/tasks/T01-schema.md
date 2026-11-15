# T01: Schema: picks.deck and round2_finished_at

Feature: async-swipe
Status: done
Model: sonnet
Depends on: none
Covers: AT20, AT28 (DB part), R22 (no data migration)

## Goal
A new additive migration gives each participant a set-once deck (`picks.deck`) and a round-2 finish marker (`participants.round2_finished_at`), with pgTAP tests and regenerated types. No TypeScript logic changes.

## Context to read first
- `CLAUDE.md` (Commands → Database; Conventions; Cloud sessions → Database: `scripts/cloud-supabase.sh --db-only`)
- `.claude/features/async-swipe/spec.md` (Data & visibility; R22, R23)
- `supabase/migrations/20261112134847_preferences_picks.sql` (style, the picks table)
- `supabase/migrations/20261112085556_core_loop_schema.sql` (participants)
- `supabase/tests/picks.test.sql` (fixture style, `throws_ok`, conditional-update checks)

## Design (copied from plan.md)
Create with `npx supabase migration new async_swipe`. Additive, nullable, no defaults, no data rewrite (R22: no migration touches in-flight sessions), compatible with the code currently in production.

```sql
-- Async swipe (.claude/features/async-swipe/spec.md).
-- picks.deck: this participant's own deck, activity ids in swipe order (R3, R5, R6).
-- null = not built yet. Set once by `update ... where deck is null`. Not a FK (same reason as sessions.deck:
-- the deck must not change when the catalogue does).
alter table public.picks add column deck uuid[];
alter table public.picks add constraint picks_deck_size
  check (deck is null or cardinality(deck) between 1 and 5);

-- participants.round2_finished_at: set when the participant swiped their last round-2 card (R10).
-- finished_at keeps meaning "finished round 1" (or the whole shared deck in legacy sessions).
alter table public.participants add column round2_finished_at timestamptz;
alter table public.participants add constraint participants_round2_after_round1
  check (round2_finished_at is null or finished_at is not null);
```
- `sessions.deck` is unchanged (non-null = legacy shared-deck session).
- RLS stays on with no policies; no grants. Nothing else changes; cleanup cascades already cover `picks` (participants → picks, sessions → participants).

## Files
- Create: `supabase/migrations/<timestamp>_async_swipe.sql`
- Create: `supabase/tests/async_swipe.test.sql`
- Modify: `src/lib/database.types.ts` (regenerated, never hand-edited)

## Steps
1. Start the DB: `scripts/cloud-supabase.sh --db-only` in a cloud session, or `npx supabase start` locally.
2. Write `supabase/tests/async_swipe.test.sql` first (below); run `npx supabase test db` and see it fail.
3. `npx supabase migration new async_swipe`; paste the SQL above.
4. `npx supabase migration up`; `npx supabase test db` green (all files).
5. `npm run db:types`; commit the regenerated file.

## Tests
File `supabase/tests/async_swipe.test.sql`, `begin; … select plan(N); … select * from finish(); rollback;`, own fixture ids (`eeeeeeee-0000-0000-0000-00000000000x` for sessions, `ffffffff-0000-0000-0000-00000000000x` for participants), codes `AsyncTest0001`…; never assume an empty database. Fixture: one deck-less session with a creator and a guest; picks rows for both with `deck` null.
- `has_column('public','picks','deck')`, `col_type_is('public','picks','deck','uuid[]')`, `col_is_null('public','picks','deck')`.
- `has_column('public','participants','round2_finished_at')`, `col_type_is(... 'timestamp with time zone')`, `col_is_null(...)`.
- `columns_are('public','picks', array['participant_id','categories','matched_ids','created_at','deck'])` — still no free-text column.
- A new picks row has `deck` null.
- `update picks set deck = '{}'` → `throws_ok … '23514'` (empty deck rejected).
- deck of 6 ids (`array(select gen_random_uuid() from generate_series(1,6))`) → `23514`.
- deck of 1 id → `lives_ok`; reset to null; deck of 5 seeded activity ids (positions 1–5, in that order) via `update … where deck is null` → `lives_ok`.
- Set-once (AT23 DB side): a second `with u as (update … set deck = <other 5 ids> where participant_id = … and deck is null returning 1) select count(*)` → `0`; deck still equals the first 5 ids.
- AT20: `update public.activities set active = false where position = 1;` then the creator's `picks.deck` is unchanged (compare with a temp table snapshot).
- `update participants set round2_finished_at = now() where id = <guest> ` while `finished_at` is null → `23514`.
- set `finished_at = now()` then `round2_finished_at = now()` → `lives_ok`.
- Access: `set local role anon;` `throws_ok('select deck from public.picks', '42501', …)`, `throws_ok('select round2_finished_at from public.participants', '42501', …)`; same for `authenticated`; `reset role`.
- `relrowsecurity` still true for `picks` and `participants`; `pg_policies` count 0 for both.
- AT28 cascade: `delete from public.sessions where id = <fixture>` → 0 `participants` and 0 `picks` rows left for the fixture ids (decks gone with the session).

## Done when
- [ ] `npx supabase test db` passes (all pgTAP files)
- [ ] `npm run db:types` produces no further diff after commit (`git diff --exit-code src/lib/database.types.ts`)
- [ ] `npm run check` and `npm test` pass
- [ ] One commit on the feature branch: `T01: schema: picks.deck and round2_finished_at`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any TypeScript that reads or writes the new columns (T03, T04, T06).
- Changing `sessions.deck`, the cleanup script, or any existing migration.
- Running `npx supabase db push` against the hosted project (the user does that before merge).

## Notes / blocked reason
- Also touched `supabase/tests/picks.test.sql`: its `columns_are` list for `picks` now includes `deck` (the old list would fail after this migration).
