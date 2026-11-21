# T02: Schema: places sessions, picks text, pool place IDs, card check, cleanup

Feature: real-places
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01b (must be `done`; apply its *Plan corrections* if any concern ID patterns)
Parallel group: B (with T03, T06, T16b; disjoint files)
Covers: AT3 (DB part), AT11–AT15 (DB part), AT20 (decide once), AT37 (columns), AT39 (pool card swipe), AT44 (cascade), AT57 (bounds group, erase); R5, R10, R11, R15, R22, R23, R29, R36, R38, R48

## Goal
One new migration adds the chip set, area (with the bounds' time) and pool state to `sessions`, the stored free text and query to `picks`, the `pool_cards` table holding **only place ID, kind and position**, a card check on `swipes` replacing its FK, and five server-only functions (`fill_pick`, `decide_pool_built`, `decide_pool_fallback`, `erase_expired_pick_texts`, `erase_old_area_bounds`). pgTAP proves it all, `db:types` is regenerated and `db:cleanup` calls both erase functions. No TypeScript logic changes.

## Context to read first
- `CLAUDE.md` (Commands → Database; Conventions; Cloud sessions → `scripts/cloud-supabase.sh --db-only`)
- `.claude/features/real-places/plan.md` → *Data model*, *Access control*
- `.claude/features/real-places/tasks/T01b-verify-details-avatars-logo.md` → *Notes → Plan corrections* (place-ID pattern, if corrected)
- `supabase/migrations/20261112134847_preferences_picks.sql` (`picks`, `is_distinct_text_array`), `20261112085556_core_loop_schema.sql` (`sessions`, `swipes`), `20261115072653_llm_calls.sql` (function style: `security invoker`, `set search_path = ''`, revoke/grant)
- `supabase/tests/async_swipe.test.sql`, `supabase/tests/llm_calls.test.sql` (fixture style, `throws_ok`, function access tests)
- `scripts/db-cleanup.mjs`

## Design (copied from plan.md)
Create with `npx supabase migration new real_places`, and paste this SQL exactly (apply a T01b place-ID pattern correction to both `~` checks if there is one):

```sql
-- Real places (.claude/features/real-places/spec.md).
-- Google content stored here is only place IDs (pool cards, area; cacheable indefinitely per the Places
-- policies) and the area's bounds (lat/lng, at most 30 days per Maps Service Specific Terms 14.3).
-- No names, ratings, prices, photos or attributions, ever (R29, D24).

-- 1. sessions: chip set (R8, R38), area (R3–R5, R48), pool state (R15, R23, R24).
alter table public.sessions
  add column chip_set text not null default 'classic' check (chip_set in ('classic', 'places')),
  add column area_text text check (area_text is null or char_length(area_text) between 2 and 60),
  add column area_place_id text check (area_place_id is null or area_place_id ~ '^[A-Za-z0-9_-]{1,300}$'),
  add column area_south double precision check (area_south between -90 and 90),
  add column area_west double precision check (area_west between -180 and 180),
  add column area_north double precision check (area_north between -90 and 90),
  add column area_east double precision check (area_east between -180 and 180),
  -- When Google returned these bounds (R48). Swipe again copies it unchanged; erase_old_area_bounds clears old ones.
  add column area_bounds_at timestamptz,
  -- null = no area (classic, or places with a failed lookup). pending → built | fallback, exactly once.
  add column pool_status text check (pool_status in ('pending', 'built', 'fallback')),
  -- Set once by the build that won the claim (R15: one build, ≤ 3 searches, 1 ranking call).
  add column pool_claimed_at timestamptz;
alter table public.sessions
  add constraint sessions_area_text_place_id check (num_nulls(area_text, area_place_id) in (0, 2)),
  add constraint sessions_area_bounds_all_or_none
    check (num_nulls(area_south, area_west, area_north, area_east, area_bounds_at) in (0, 5)),
  add constraint sessions_area_bounds_need_area check (area_south is null or area_text is not null),
  add constraint sessions_area_bounds_order check (area_south is null or area_south <= area_north),
  add constraint sessions_area_places_only check (area_text is null or chip_set = 'places'),
  add constraint sessions_pool_iff_area check ((pool_status is null) = (area_text is null)),
  add constraint sessions_pool_claim check (pool_claimed_at is null or pool_status is not null);

-- 2. picks: places chip ids (R8), stored free text and query (R10, R11).
-- Supersedes "No free-text column, ever (R8)" of the preferences_picks migration, for places sessions only:
-- free_text and place_query are written only by fill_pick while the session's pool is pending, and erased
-- by decide_pool_built / decide_pool_fallback / erase_expired_pick_texts or with the session (real-places R11).
alter table public.picks drop constraint picks_categories_check;
alter table public.picks add constraint picks_categories_check check (
  cardinality(categories) between 3 and 6
  and public.is_distinct_text_array(categories)
  and (categories <@ array['food-drink','entertainment','active','outdoors','culture','chill']::text[]
       or categories <@ array['eat','drinks','coffee','games','parks','museums']::text[])
);
alter table public.picks
  add column free_text text check (free_text is null or char_length(free_text) between 1 and 200),
  add column place_query text check (place_query is null or char_length(place_query) between 1 and 40);

-- 3. pool_cards: the 8 chosen places, as Google place IDs only (R22, R29, D24). Details are fetched on view.
create table public.pool_cards (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  position smallint not null check (position between 1 and 8),
  place_id text not null check (place_id ~ '^[A-Za-z0-9_-]{1,300}$'),
  kind text not null check (kind in ('restaurant','bar','cafe','bowling_alley','arcade','escape_room','park','museum')),
  created_at timestamptz not null default now(),  -- ours, not Google content; used by the AT51 timing query
  unique (session_id, position),
  unique (session_id, place_id)
);
comment on table public.pool_cards is
  'real-places pool: place ID, our kind and position only. Never store Google names, ratings, prices, photos or attributions (R29).';
alter table public.pool_cards enable row level security;
revoke all on public.pool_cards from anon, authenticated;

-- 4. swipes: a card is a catalogue activity or a pool card of the swiper's own session.
alter table public.swipes drop constraint swipes_activity_id_fkey;
comment on column public.swipes.activity_id is
  'Card id: activities.id (curated decks) or pool_cards.id of the same session (real-places). Checked by trigger swipes_card_exists.';
create function public.swipes_card_exists() returns trigger
  language plpgsql security invoker set search_path = ''
  as $$
  begin
    if exists (select 1 from public.activities a where a.id = new.activity_id)
       or exists (select 1 from public.pool_cards c
                  join public.participants p on p.session_id = c.session_id
                  where c.id = new.activity_id and p.id = new.participant_id) then
      return new;
    end if;
    raise exception 'swipe card not found' using errcode = '23503';
  end $$;
revoke execute on function public.swipes_card_exists() from public, anon, authenticated;
create trigger swipes_card_exists before insert or update of activity_id, participant_id on public.swipes
  for each row execute function public.swipes_card_exists();

-- 5. Writers. Each locks the session row first, so they serialise (R11 a/b, R15).
-- fill_pick: finish the free-text step. Text and query are kept only while the pool is pending.
create function public.fill_pick(p_participant_id uuid, p_matched_ids uuid[], p_free_text text, p_place_query text)
  returns boolean language plpgsql volatile security invoker set search_path = ''
  as $$
  declare v_status text;
  begin
    select s.pool_status into v_status
      from public.sessions s join public.participants p on p.session_id = s.id
      where p.id = p_participant_id
      for update of s;
    update public.picks
      set matched_ids = p_matched_ids,
          free_text = case when v_status = 'pending' then p_free_text else null end,
          place_query = case when v_status = 'pending' then p_place_query else null end
      where participant_id = p_participant_id and matched_ids is null;
    return found;
  end $$;

-- decide_pool_built: one transaction inserts the 8 place IDs, marks built and erases texts and queries (AT13).
create function public.decide_pool_built(p_session_id uuid, p_cards jsonb)
  returns boolean language plpgsql volatile security invoker set search_path = ''
  as $$
  declare v_status text;
  begin
    select pool_status into v_status from public.sessions where id = p_session_id for update;
    if v_status is distinct from 'pending' then return false; end if;
    insert into public.pool_cards (session_id, position, place_id, kind)
      select p_session_id, c.position, c.place_id, c.kind
      from pg_catalog.jsonb_to_recordset(p_cards) as c(position smallint, place_id text, kind text);
    if (select count(*) from public.pool_cards where session_id = p_session_id) <> 8 then
      raise exception 'pool must have 8 cards' using errcode = '23514';
    end if;
    update public.sessions set pool_status = 'built' where id = p_session_id;
    update public.picks set free_text = null, place_query = null
      where participant_id in (select id from public.participants where session_id = p_session_id);
    return true;
  end $$;

-- decide_pool_fallback: mark fallback and erase texts and queries in the same transaction (R11 b, R23, R24).
create function public.decide_pool_fallback(p_session_id uuid)
  returns boolean language plpgsql volatile security invoker set search_path = ''
  as $$
  declare v_status text;
  begin
    select pool_status into v_status from public.sessions where id = p_session_id for update;
    if v_status is distinct from 'pending' then return false; end if;
    update public.sessions set pool_status = 'fallback' where id = p_session_id;
    update public.picks set free_text = null, place_query = null
      where participant_id in (select id from public.participants where session_id = p_session_id);
    return true;
  end $$;

-- erase_expired_pick_texts: R11 + A8, called by scripts/db-cleanup.mjs. Returns rows erased.
create function public.erase_expired_pick_texts() returns integer
  language sql volatile security invoker set search_path = ''
  as $$
    with erased as (
      update public.picks k set free_text = null, place_query = null
      from public.participants p join public.sessions s on s.id = p.session_id
      where k.participant_id = p.id and s.expires_at <= pg_catalog.now()
        and (k.free_text is not null or k.place_query is not null)
      returning 1
    )
    select count(*)::integer from erased
  $$;

-- erase_old_area_bounds: R48. Bounds may be cached ≤ 30 days; erase at 29 so a daily run never lets one pass 30.
create function public.erase_old_area_bounds() returns integer
  language sql volatile security invoker set search_path = ''
  as $$
    with erased as (
      update public.sessions
        set area_south = null, area_west = null, area_north = null, area_east = null, area_bounds_at = null
      where area_bounds_at <= pg_catalog.now() - interval '29 days'
      returning 1
    )
    select count(*)::integer from erased
  $$;

revoke execute on function public.fill_pick(uuid, uuid[], text, text) from public, anon, authenticated;
revoke execute on function public.decide_pool_built(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.decide_pool_fallback(uuid) from public, anon, authenticated;
revoke execute on function public.erase_expired_pick_texts() from public, anon, authenticated;
revoke execute on function public.erase_old_area_bounds() from public, anon, authenticated;
grant execute on function public.fill_pick(uuid, uuid[], text, text) to service_role;
grant execute on function public.decide_pool_built(uuid, jsonb) to service_role;
grant execute on function public.decide_pool_fallback(uuid) to service_role;
grant execute on function public.erase_expired_pick_texts() to service_role;
grant execute on function public.erase_old_area_bounds() to service_role;
```

Notes:
- `picks_categories_check` and `swipes_activity_id_fkey` are Postgres's default names for the inline constraints. If `migration up` says one doesn't exist, look up the real name with `select conname from pg_constraint where conrelid = 'public.picks'::regclass` and use it (record it in *Notes*).
- **Cleanup** (`scripts/db-cleanup.mjs`), in this order, each always run (like the purge), each failure printing only `error.message` (never `error.details`) and setting `failed = true`:
  1. `db.rpc("erase_expired_pick_texts")` → `Erased stored free text from <n> pick(s) of expired sessions.` / `Free-text erase failed: <message>`;
  2. `db.rpc("erase_old_area_bounds")` → `Erased area bounds older than 29 days from <n> session(s).` / `Area bounds erase failed: <message>`;
  3. the existing session delete;
  4. the existing `purge_old_llm_calls`.

  Update the header comment to name both new steps.

## Files
- Create: `supabase/migrations/<timestamp>_real_places.sql`
- Create: `supabase/tests/real_places.test.sql`
- Modify: `supabase/tests/picks.test.sql`, `supabase/tests/async_swipe.test.sql` (their `columns_are` lists for `picks` now include `free_text`, `place_query`; reword the "no free-text column" descriptions to "picks columns (real-places adds free_text, place_query)")
- Modify: `src/lib/database.types.ts` (regenerated, never hand-edited)
- Modify: `scripts/db-cleanup.mjs`

## Steps
1. Start the DB (`scripts/cloud-supabase.sh --db-only` in a cloud session, or `npx supabase start` locally).
2. Write `supabase/tests/real_places.test.sql` (below), run `npx supabase test db`, see it fail.
3. `npx supabase migration new real_places`; paste the SQL; `npx supabase migration up`.
4. Fix the two existing pgTAP files' `columns_are`; `npx supabase test db` green (all files).
5. Edit `scripts/db-cleanup.mjs`.
6. `npm run db:types`; `npm run check`; `npm test`.

## Tests
File `supabase/tests/real_places.test.sql`: `begin; … select plan(N); … select * from finish(); rollback;`. Own fixture ids (`a1a1a1a1-0000-0000-0000-00000000000x` sessions, `b1b1b1b1-0000-0000-0000-00000000000x` participants), codes `PlacesTest0001`…; never assume an empty database; scope every count to fixture ids. Fixtures:
- S1 = places session with area (`chip_set 'places'`, `area_text 'Koregaon Park, Pune'`, `area_place_id 'ChIJtest'`, bounds `18.53, 73.88, 18.55, 73.91`, `area_bounds_at now()`, `pool_status 'pending'`), creator C1 and guest G1, picks for both (`array['eat','parks','museums']`, `array['eat','drinks','games']`, `matched_ids` null);
- S2 = places session with no area (`chip_set 'places'`, all area columns null, `pool_status` null), creator C2, picks `array['eat','drinks','coffee']`;
- S3 = a classic session inserted **without** `chip_set`.

`cards8` = a jsonb array of 8 objects `{ "position": 1..8, "place_id": "ChIJp1".."ChIJp8", "kind": <from the list> }`.

Schema and access:
1. `has_column` / `col_type_is`: `sessions.chip_set` (text, `col_not_null`, `col_default_is 'classic'`), `area_text`, `area_place_id`, `area_south`…`area_east` (double precision), `area_bounds_at` (timestamptz), `pool_status`, `pool_claimed_at` (timestamptz); `picks.free_text`, `picks.place_query`.
2. "AT37": `columns_are('public','pool_cards', array['id','session_id','position','place_id','kind','created_at'])` (no Google content column).
3. S3's `chip_set` is `'classic'` (R38).
4. `relrowsecurity` true and 0 policies on `pool_cards`.
5. `set local role anon`: `throws_ok` 42501 for `select * from public.pool_cards`, `select area_text from public.sessions`, `select area_bounds_at from public.sessions`, `select free_text from public.picks`, and calling each of the five functions; the same for `authenticated`; `reset role`.

Session checks (each `throws_ok … '23514'`):
6. `area_text` without `area_place_id`, and the reverse;
7. some bounds without `area_bounds_at`; `area_bounds_at` without bounds; bounds with `area_text` null (and `pool_status` null);
8. `area_text` of 1 char and of 61 chars; `area_place_id 'Ch IJ'` (space) and of 301 chars;
9. an area on a `chip_set 'classic'` session;
10. `area_south > area_north`;
11. `pool_status 'pending'` with no area; `pool_status` null with an area;
12. `pool_status 'other'`; `chip_set 'other'`.
13. `lives_ok`: "AT57 bounds group is separately nullable": update S1-like session S7 (area with bounds) to set the four bounds and `area_bounds_at` to null, keeping text and place ID.

Picks checks:
14. `throws_ok 23514`: mixed sets `array['eat','chill','parks']`; 2 places chips; `array['eat','eat','parks']`; `free_text` of 201 chars; `free_text = ''`; `place_query` of 41 chars.
15. `lives_ok`: a places set of 6 and a classic set of 3.

`fill_pick` (AT11, AT12):
16. `fill_pick(C1, '{}'::uuid[], 'Japanese food, somewhere cosy', 'japanese restaurant')` → `true`; C1's row holds `matched_ids '{}'`, that text and that query.
17. A second `fill_pick(C1, …)` → `false`, row unchanged.
18. "non-pending ignores text": `fill_pick(C2, '{}', 'secret', 'ramen')` → `true`, C2's `free_text` and `place_query` null.

Pool claim and outcome (AT13, AT14, AT20):
19. Claim statement `with u as (update public.sessions set pool_claimed_at = now() where id = S1 and pool_status = 'pending' and pool_claimed_at is null returning 1) select count(*)` → 1; again → 0.
20. Fill G1 with `'rooftop bar with Sam'` and `'rooftop bar'`.
21. `decide_pool_built(S1, <7 cards>)` → `throws_ok 23514`; afterwards S1 `pending`, 0 `pool_cards`, C1/G1 still hold their text.
22. "AT13": `decide_pool_built(S1, cards8)` → `true`; then **in one select**: S1 `built`, 8 `pool_cards`, 0 picks of S1 with text or query not null. Card at position 1 has `place_id 'ChIJp1'` and its kind.
23. "decide once": again → `false`; `decide_pool_fallback(S1)` → `false`; still 8 cards, `built`.
24. "AT14": pending S4 with two participants and texts: `decide_pool_fallback(S4)` → `true`; `fallback`; texts and queries null; `decide_pool_built(S4, cards8)` → `false`, 0 cards.
25. `pool_cards` direct inserts: `throws_ok 23514` for position 9, place id `'bad id'`, place id `''`, kind `'cinema'`; `throws_ok 23505` for a duplicate position or place id in one session.

Swipes (AT39):
26. `lives_ok`: G1 swipes an S1 pool card (position 2); C1 swipes a catalogue activity.
27. `throws_ok 23503`: C2 (S2) swipes an S1 pool card; anyone swipes `gen_random_uuid()`.
28. A second swipe on the same pool card → `23505`.

Erase (AT15, AT57):
29. "AT15": S5 expired 1 minute ago (`created_at = now() - interval '7 days 1 minute'`, `expires_at = now() - interval '1 minute'`), pending, one participant with text and query; S6 identical but not expired. Insert an `llm_calls` fixture row (as in `llm_calls.test.sql`). `erase_expired_pick_texts()` → ≥ 1; S5's pick text/query null; S6's unchanged; S5's session row still exists; the `llm_calls` row still exists.
30. "AT57": S8 with `area_bounds_at = now() - interval '29 days 1 minute'` and S9 with `now() - interval '28 days 23 hours'` (both with text, place id and bounds; `pool_status 'built'`). `erase_old_area_bounds()` → ≥ 1; S8's four bounds and `area_bounds_at` null, its `area_text` and `area_place_id` kept; S9 unchanged. Then `select count(*) from sessions where id in (fixture ids) and area_bounds_at < now() - interval '30 days'` → 0.

Cascade (AT44):
31. `delete from public.sessions where id = S1` → 0 `pool_cards`, participants, picks and swipes left for S1's fixtures.

## Done when
- [ ] `npx supabase test db` passes (all pgTAP files)
- [ ] `npm run db:types` produces no further diff after commit (`git diff --exit-code src/lib/database.types.ts`)
- [ ] `npm run check` and `npm test` pass
- [ ] `node --check scripts/db-cleanup.mjs`
- [ ] One commit on the feature branch: `T02: schema: places sessions, picks text, pool place IDs, card check, cleanup`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any TypeScript that reads or writes the new columns or calls the functions (T10–T14b).
- Editing an applied migration. `npx supabase db push` (the user, before merge).

## Notes / blocked reason
**DONE.** Migration `supabase/migrations/20261116164538_real_places.sql`.

Deviations:
- **Place-ID check rewritten.** Postgres regexes allow at most 255 repetitions, so `~ '^[A-Za-z0-9_-]{1,300}$'` throws "invalid regular expression: invalid repetition count(s)" the moment a non-null value is checked. Both checks (`sessions.area_place_id`, `pool_cards.place_id`) are now `char_length(x) <= 300 and x ~ '^[A-Za-z0-9_-]+$'`. Same accepted set as the TS `PLACE_ID_RE` (`{1,300}`), so T03 etc. need no change. T01b had no place-ID plan correction.
- The migration was first applied with the broken regex on the (fresh, local cloud) DB, then fixed in the file and the two constraints altered by hand to match, instead of a `db reset`. Constraint names `picks_categories_check` and `swipes_activity_id_fkey` were as expected. A fresh `migration up` of the file applies the corrected SQL; it was not replayed from scratch here.
- `real_places.test.sql` has 109 tests; claim statements (19) are written as `with u as (update ...) select is(count(*)::int, n, ...) from u`, because data-modifying CTEs can't sit in a subselect.
- `scripts/db-cleanup.mjs` runs both erase steps before the session delete, as specified; `src/lib/database.types.ts` regenerated.
