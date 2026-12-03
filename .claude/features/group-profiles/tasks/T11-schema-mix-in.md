# T11: Schema: sessions.mix_in and erase points

Feature: group-profiles
Status: done
Model: sonnet
Depends on: T10 (PR 1 complete; work on `feat/group-profiles-plan`, branched from `feat/group-profiles`)
Covers: AT28 (DB), AT31 (DB backstop), AT20/AT34 (group size 1 only)

## Goal
A solo session can carry up to 5 unnamed interest sets in `sessions.mix_in`. The DB allows them only with group size 1 and only in the right shape, and lets an update only erase them. They're erased in the same transaction that writes the creator's deck (when no pool is pending) or that decides the pool.

## Context to read first
- `CLAUDE.md` (Schema; Conventions; "Free text and the model-written query are … erased in the write that stores the pool or the fallback"; regex repetition ≤ 255; write migration files directly)
- `supabase/migrations/20261116164538_real_places.sql` (sections 5 onward: `fill_pick`, `decide_pool_built`, `decide_pool_fallback`, the revoke/grant lines). **You copy these two function bodies verbatim.**
- `supabase/migrations/20261124112925_planner_day.sql` (trigger style), `supabase/migrations/20261124074952_my_interests.sql` (`interest_ids_ok` shape-check style)
- `supabase/tests/real_places.test.sql`, `supabase/tests/plan_setup_groups.test.sql` (session and participant fixtures)
- `src/lib/db/picks.ts` (`setParticipantDeckIfUnset`: the plain update you replace with a function in T15)

## Design (copied from plan.md)
File `supabase/migrations/20261128110000_session_mix_in.sql` (a timestamp later than every migration, including T02's):
1. `public.mix_in_ok(m jsonb) returns boolean`, `language sql immutable security invoker set search_path = ''`. It returns true iff all of these hold:
   - `jsonb_typeof(m) = 'array'` and its length is 1 to 5;
   - every element `s` is an array of length 1 to 6;
   - every element of `s` is a JSON string matching `'^[a-z][a-z0-9_]{0,31}$'`, and they're distinct within `s`.

   Use `CASE` (or nested `CASE`) so a non-array at any level returns false instead of raising (`jsonb_array_length` raises on non-arrays). Wrap the whole thing in `coalesce(…, false)`.
2. `alter table public.sessions add column mix_in jsonb;`
   `alter table public.sessions add constraint sessions_mix_in_ok check (mix_in is null or (group_size = 1 and public.mix_in_ok(mix_in)));`
3. `public.sessions_mix_in_erase_only()` trigger function (plpgsql, `security invoker`, `set search_path = ''`): if `new.mix_in is not null and new.mix_in is distinct from old.mix_in`, raise `'mix-ins can only be erased'` with errcode `23514`; return new. Trigger: `create trigger sessions_mix_in_erase_only before update of mix_in on public.sessions for each row execute function public.sessions_mix_in_erase_only();`
4. `public.set_participant_deck(p_participant_id uuid, p_deck uuid[]) returns boolean`, plpgsql, volatile, `security invoker`, `set search_path = ''`:
   ```
   declare v_session uuid; v_status text; v_set boolean;
   select s.id, s.pool_status into v_session, v_status
     from public.sessions s join public.participants p on p.session_id = s.id
     where p.id = p_participant_id for update of s;
   update public.picks set deck = p_deck where participant_id = p_participant_id and deck is null;
   v_set := found;
   if v_set and v_status is distinct from 'pending' then
     update public.sessions set mix_in = null where id = v_session and mix_in is not null;
   end if;
   return v_set;
   ```
5. `create or replace function public.decide_pool_built(p_session_id uuid, p_cards jsonb)` and `public.decide_pool_fallback(p_session_id uuid)`: the exact bodies from `20261116164538_real_places.sql`, except that `update public.sessions set pool_status = 'built' where …` becomes `update public.sessions set pool_status = 'built', mix_in = null where …` (and the same with `'fallback'`). Nothing else changes.
6. `revoke execute on function public.mix_in_ok(jsonb), public.sessions_mix_in_erase_only(), public.set_participant_deck(uuid, uuid[]) from public, anon, authenticated;` `grant execute on function public.mix_in_ok(jsonb), public.set_participant_deck(uuid, uuid[]) to service_role;` Restate the revoke/grant lines for both `decide_pool_*`.

Comments in plain words: "Unnamed interest sets for a solo session; erased when the deck is built or the pool is decided."

## Files
- Create: `supabase/migrations/20261128110000_session_mix_in.sql`, `supabase/tests/session_mix_in.test.sql`
- Modify: `src/lib/database.types.ts` (`npm run db:types`)

## Steps
1. Write the pgTAP file; run `npm run db:test`; see it fail.
2. Write the migration; `npx supabase migration up`; `npm run db:test` until every file passes (including `real_places.test.sql`, which proves the replaced functions still behave).
3. `npm run db:types`; `npm run check`.

## Tests
`supabase/tests/session_mix_in.test.sql`. Fixtures: sessions with unique codes (e.g. `'mixT01xx'`, using the code format other tests use), each with a creator participant; counts are scoped to these ids.
- Structure: the column `mix_in` exists with type `jsonb`; the constraint `sessions_mix_in_ok` exists; as `anon` and as `authenticated`, `execute` on `set_participant_deck` and `mix_in_ok` throws `42501`.
- `mix_in_ok` (call as postgres):
  - true for `'[["eat"]]'`, `'[["eat","games"],["parks"]]'` and five sets of six;
  - false (not an error) for `'null'::jsonb`, `'{}'`, `'"eat"'`, `'[]'`, six sets, `'[[]]'`, `'[["eat","eat"]]'`, a set of 7, `'[[1]]'`, `'[["Eat"]]'`, `'[["food-drink"]]'`, `'["eat"]'` (element not an array), `'[[["eat"]]]'`.
- Insert rules:
  - group size 1 with `'[["eat"]]'` lives;
  - group size 2 with `'[["eat"]]'` throws `23514`;
  - group size 1 with `'[["eat","eat"]]'` throws `23514`;
  - null `mix_in` with group size 3 lives (sessions without sets are unchanged).
- Erase only:
  - `update … set mix_in = '[["parks"]]'` on a session holding `'[["eat"]]'` throws `23514`;
  - `update … set mix_in = null` lives;
  - setting null to non-null throws `23514`;
  - an update of another column (e.g. `pool_claimed_at`) on a session with mix-ins lives and leaves `mix_in` unchanged.
- `set_participant_deck`, AT28 curated:
  - a curated session (`pool_status` null) with mix-ins and the creator's picks row (deck null): the call returns true, `picks.deck` is set, and `mix_in` is null;
  - a second call returns false and the deck is unchanged.
- `set_participant_deck` with a pending pool: a session with `pool_status = 'pending'` and mix-ins → returns true, the deck is set, and `mix_in` is still present.
- `set_participant_deck` with no mix-ins: returns true; the session row is otherwise unchanged.
- AT28 pool built: on a pending session with mix-ins and a creator pick, `decide_pool_built(id, <8 cards jsonb as in real_places.test.sql>)` returns true, `mix_in` is null, `pool_status = 'built'`, and pick `free_text` / `place_query` are null.
- AT28 fallback: `decide_pool_fallback` on another pending session with mix-ins returns true, `mix_in` is null, `pool_status = 'fallback'`.
- Deletion: deleting a session with mix-ins lives (nothing references the column).

## Done when
- [ ] `npm run check` passes
- [ ] `npm run db:test` passes (all files)
- [ ] `src/lib/database.types.ts` regenerated and committed
- [ ] One commit on `feat/group-profiles-plan`: `T11: Schema: sessions.mix_in and erase points`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- TypeScript use of the column (T14 to T17). Cleanup changes (none: undecided sets go with the session row).

## Notes / blocked reason
Migration is `20261128130000_session_mix_in.sql` (not 110000): PR 1's `20261128120000_profile_name_visible.sql` is later than the planned timestamp, and `migration up` refuses an earlier one. Test fixtures needed area columns for pending pools and three chips in picks (check constraints); the "other column" update uses `expires_at` because `pool_claimed_at` is constrained.
