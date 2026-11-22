# T09: Schema: group size, capacity trigger, join order

Feature: plan-setup (PR 2; branch `feat/plan-setup-groups` from `main` after PR 1 merged)
Status: done
Model: sonnet
Depends on: T08 (PR 1 merged)
Covers: AT12 (group size), AT14 and AT15 (DB), AT17 (DB), AT47 (erase for 4), AT53

## Goal
Sessions get `group_size` (1–6, default 2). The database refuses more than `group_size` participants, even under concurrent joins. The data layer exposes `SessionRow.groupSize`, returns participants in join order, and maps "session full" to `insertGuest` → `"taken"`.

## Context to read first
- `CLAUDE.md` (Conventions; *Cloud sessions*: `scripts/cloud-supabase.sh --db-only`)
- `.claude/features/plan-setup/spec.md`: R10, R11, R14, R34, R35, R42
- `supabase/migrations/20261112085556_core_loop_schema.sql` (the `participants` table and its `unique (session_id, role)`)
- `supabase/migrations/<…>_plan_setup.sql` (PR 1: `sessions_setup_immutable`)
- `supabase/tests/sessions.test.sql` (line ~57: "a second guest is rejected" expects `23505`), `supabase/tests/real_places.test.sql` (fixtures for picks with free text)
- `src/lib/db/sessions.ts` (`getSessionByCode`, `getParticipantsAndCaller`, `insertGuest`)

## Design (copied from plan.md)
Migration `plan_setup_groups`:
```sql
alter table public.sessions add column group_size smallint not null default 2 check (group_size between 1 and 6);
alter table public.participants drop constraint participants_session_id_role_key;
create unique index participants_one_creator on public.participants (session_id) where role = 'creator';
create index participants_session_id_idx on public.participants (session_id);
```
- `public.participants_capacity()`:
  - `returns trigger language plpgsql security invoker set search_path = ''`;
  - `select s.group_size into v_size from public.sessions s where s.id = new.session_id for update;`
  - `if not found then return new; end if;` (the FK rejects it);
  - `select count(*) into v_count from public.participants p where p.session_id = new.session_id;`
  - `if v_count >= v_size then raise exception 'session_full' using errcode = '23514'; end if; return new;`
  - trigger `participants_capacity before insert or update of session_id on public.participants for each row`;
  - revoke execute from `public, anon, authenticated`;
  - comment: the row lock serialises joins, and under READ COMMITTED the count runs after the lock is granted, so it sees the winner (R11).
- `create or replace function public.sessions_setup_immutable()` now also compares `group_size`. Then `drop trigger sessions_setup_immutable on public.sessions;` and re-create it as `before update of occasion, time_block, time_start, time_end, group_size`.
- Data layer (`src/lib/db/sessions.ts`):
  - `SessionRow.groupSize: number`, selected as `group_size`.
  - `getParticipantsAndCaller` also selects `created_at` and sorts in TypeScript: creator first, then `created_at` ascending, then `id`. `ParticipantRow` is unchanged; the order is the contract ("participants in join order").
  - `insertGuest`: `"taken"` iff `error.code === "23514" && error.message === "session_full"`. Remove the `participants_session_id_role_key` check. Any other error throws. Update the doc comment.

## Files
- Create: `supabase/migrations/<timestamp>_plan_setup_groups.sql`
- Create: `supabase/tests/plan_setup_groups.test.sql`
- Modify: `supabase/tests/sessions.test.sql` (only the "second guest" assertion)
- Modify: `src/lib/database.types.ts` (regenerated)
- Modify: `src/lib/db/sessions.ts`

## Steps
1. Write `plan_setup_groups.test.sql` first. In `sessions.test.sql`, change the expected code of "a second guest is rejected (session is full)" from `'23505'` to `'23514'`, with message `'session_full'`. The default group size is 2, so the meaning is unchanged.
2. Create the migration, `npx supabase migration up`, `npm run db:test`.
3. `npm run db:types`; update `sessions.ts`.
4. `npm run check`, `npm test`.

## Tests
`supabase/tests/plan_setup_groups.test.sql` (own fixture ids `d6d6d6d6-…`):
1. "existing and default rows are pairs (R35)": a session inserted without `group_size` has 2.
2. "bounds": `group_size` 0 and 7 → `23514`; 1 and 6 insert.
3. "AT14: N = 4 takes 4". For a `group_size 4` session:
   - insert the creator and 3 guests → `lives_ok`;
   - a 5th guest → `throws_ok(…, '23514', 'session_full')`;
   - `count(*) = 4`.
4. "AT15: capacity holds for sequential racers": in the same session, two more guest inserts each throw `session_full`, and the count stays 4. (Real concurrency is manual M13.)
5. "AT17: solo is full at create": `group_size 1`; insert the creator, then a guest → `session_full`.
6. "one creator per session": a second `role 'creator'` in a `group_size 3` session → `23505`.
7. "several guests allowed": a `group_size 3` session takes creator + 2 guests.
8. "AT12: group size can't change": `update … set group_size = 6` → `23514`. Occasion is still immutable too (repeat one PR 1 case).
9. "AT47: fallback erases all four texts": in a places `group_size 4` session (copy the real_places fixture shape: `chip_set 'places'`, `area_*`, `pool_status 'pending'`), give 4 participants picks with `free_text` and `place_query` via `fill_pick`. `select decide_pool_fallback(id)` returns true, and `count(*) where free_text is not null or place_query is not null` is 0 across the 4.
10. "AT53: cleanup erases texts of a group that never filled": a `group_size 3` places session with 2 participants holding texts. Set `expires_at` to the past (move `created_at` back first to satisfy the check). Then `erase_expired_pick_texts()` returns ≥ 2, and both texts are null.
11. "trigger function not executable by anon": `has_function_privilege('anon', 'public.participants_capacity()', 'execute')` is false.

Manual (for the PR):
- **M13 (AT15, concurrency):**
  1. With local Supabase, create a `group_size 4` session with a creator and 2 guests.
  2. In two `psql` sessions, run `begin; insert into participants (session_id, role, token_hash) values (…,'guest', <hash A>);` in the first, and the same with `<hash B>` in the second. The second blocks.
  3. `commit` the first. Expected: the second fails with `session_full`, and the count is 4.

## Done when
- [ ] `npm run check` passes
- [ ] `npm run db:test` passes
- [ ] `npm run db:types` leaves no diff after commit
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T09: schema for group size and capacity`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Writing `group_size` at create (T16), and view rules (T12).

## Notes / blocked reason
Migration is `20261122090000_plan_setup_groups.sql`. `plan_setup_groups.test.sql` plans 21 assertions (the task list expands to 21). `getParticipantsAndCaller` sorts in TypeScript (creator, created_at, id); `caller` is found in the sorted rows. M13 (real concurrency) not run here.
