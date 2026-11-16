# T02: Schema: places sessions, picks text, pool cards, card check, cleanup

Feature: real-places
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01 (must be `done`; apply its *Plan corrections* if any concern the schema)
Parallel group: B (with T03, T06; disjoint files)
Covers: AT3 (DB part), AT11–AT15 (DB part), AT20 (decide once), AT37 (columns), AT39 (pool card swipe), AT44 (cascade); R5, R10, R11, R15, R22, R23, R29, R36, R38

## Goal
One new migration adds the chip set, area and pool state to `sessions`, the stored free text and query to `picks`, the `pool_cards` snapshot table, a card check on `swipes` that replaces its FK to `activities`, and four server-only functions (`fill_pick`, `decide_pool_built`, `decide_pool_fallback`, `erase_expired_pick_texts`). pgTAP proves it all, `db:types` is regenerated and `db:cleanup` erases expired texts. No TypeScript logic changes.

## Context to read first
- `CLAUDE.md` (Commands → Database; Conventions; Cloud sessions → `scripts/cloud-supabase.sh --db-only`)
- `.claude/features/real-places/plan.md` → *Data model*, *Access control*
- `.claude/features/real-places/tasks/T01-verify-google-terms.md` → *Notes → Plan corrections* (apply any that touch columns or checks)
- `supabase/migrations/20261112134847_preferences_picks.sql` (`picks`, `is_distinct_text_array`), `20261112085556_core_loop_schema.sql` (`sessions`, `swipes`), `20261115072653_llm_calls.sql` (function style: `security invoker`, `set search_path = ''`, revoke/grant)
- `supabase/tests/async_swipe.test.sql`, `supabase/tests/llm_calls.test.sql` (fixture style, `throws_ok`, function access tests)
- `scripts/db-cleanup.mjs`

## Design (copied from plan.md)
Create with `npx supabase migration new real_places`, and paste this SQL exactly:

```sql
-- Real places (.claude/features/real-places/spec.md).

-- 1. sessions: chip set (R8, R38), area (R3–R5), pool state (R15, R23, R24).
alter table public.sessions
  add column chip_set text not null default 'classic' check (chip_set in ('classic', 'places')),
  add column area_text text check (area_text is null or char_length(area_text) between 2 and 60),
  add column area_place_id text check (area_place_id is null or char_length(area_place_id) between 1 and 300),
  add column area_south double precision check (area_south between -90 and 90),
  add column area_west double precision check (area_west between -180 and 180),
  add column area_north double precision check (area_north between -90 and 90),
  add column area_east double precision check (area_east between -180 and 180),
  -- null = no area (classic, or places with a failed lookup). pending → built | fallback, exactly once.
  add column pool_status text check (pool_status in ('pending', 'built', 'fallback')),
  -- Set once by the build that won the claim (R15: one build, ≤ 3 searches, 1 ranking call).
  add column pool_claimed_at timestamptz;
alter table public.sessions
  add constraint sessions_area_all_or_none
    check (num_nulls(area_text, area_place_id, area_south, area_west, area_north, area_east) in (0, 6)),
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

-- 3. pool_cards: the 7-day snapshot of the 8 chosen places (R22, R29, D10).
create table public.pool_cards (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  position smallint not null check (position between 1 and 8),
  place_id text not null check (char_length(place_id) between 1 and 300),
  kind text not null check (kind in ('restaurant','bar','cafe','bowling_alley','arcade','escape_room','park','museum')),
  name text not null check (char_length(name) between 1 and 200),
  short_area text check (short_area is null or char_length(short_area) between 1 and 100),
  rating numeric(2,1) check (rating is null or rating between 1 and 5),
  rating_count integer check (rating_count is null or rating_count >= 0),
  price_level smallint check (price_level is null or price_level between 1 and 4),
  price_currency text check (price_currency is null or price_currency ~ '^[A-Z]{3}$'),
  photo_name text check (photo_name is null or char_length(photo_name) between 1 and 500),
  photo_author_name text check (photo_author_name is null or char_length(photo_author_name) between 1 and 200),
  photo_author_uri text check (photo_author_uri is null or (char_length(photo_author_uri) <= 500 and photo_author_uri ~ '^https://')),
  created_at timestamptz not null default now(),
  unique (session_id, position),
  unique (session_id, place_id),
  check (photo_name is not null or (photo_author_name is null and photo_author_uri is null))
);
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

-- decide_pool_built: one transaction inserts the 8 cards, marks built and erases texts and queries (AT13).
create function public.decide_pool_built(p_session_id uuid, p_cards jsonb)
  returns boolean language plpgsql volatile security invoker set search_path = ''
  as $$
  declare v_status text;
  begin
    select pool_status into v_status from public.sessions where id = p_session_id for update;
    if v_status is distinct from 'pending' then return false; end if;
    insert into public.pool_cards (session_id, position, place_id, kind, name, short_area, rating, rating_count,
        price_level, price_currency, photo_name, photo_author_name, photo_author_uri)
      select p_session_id, c.position, c.place_id, c.kind, c.name, c.short_area, c.rating, c.rating_count,
        c.price_level, c.price_currency, c.photo_name, c.photo_author_name, c.photo_author_uri
      from pg_catalog.jsonb_to_recordset(p_cards) as c(position smallint, place_id text, kind text, name text,
        short_area text, rating numeric, rating_count integer, price_level smallint, price_currency text,
        photo_name text, photo_author_name text, photo_author_uri text);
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

-- erase_expired_pick_texts: R11 + A8, called by scripts/db-cleanup.mjs before session deletion. Returns rows erased.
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

revoke execute on function public.fill_pick(uuid, uuid[], text, text) from public, anon, authenticated;
revoke execute on function public.decide_pool_built(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.decide_pool_fallback(uuid) from public, anon, authenticated;
revoke execute on function public.erase_expired_pick_texts() from public, anon, authenticated;
grant execute on function public.fill_pick(uuid, uuid[], text, text) to service_role;
grant execute on function public.decide_pool_built(uuid, jsonb) to service_role;
grant execute on function public.decide_pool_fallback(uuid) to service_role;
grant execute on function public.erase_expired_pick_texts() to service_role;
```

Notes:
- The constraint names `picks_categories_check` and `swipes_activity_id_fkey` are Postgres's defaults for the inline checks. If `migration up` says one doesn't exist, look up the real name with `select conname from pg_constraint where conrelid = 'public.picks'::regclass` and use that (record it in *Notes*).
- **Cleanup** (`scripts/db-cleanup.mjs`): before the session delete, call `db.rpc("erase_expired_pick_texts")`. It always runs (like the purge), prints `Erased stored free text from <n> pick(s) of expired sessions.` on success, and on error prints `Free-text erase failed: <error.message>` and sets `failed = true`. Update the header comment to name it. The function only updates two nullable columns, so the error message can't quote free text, but **don't print `error.details`**.

## Files
- Create: `supabase/migrations/<timestamp>_real_places.sql`
- Create: `supabase/tests/real_places.test.sql`
- Modify: `supabase/tests/picks.test.sql`, `supabase/tests/async_swipe.test.sql` (their `columns_are` lists for `picks` now include `free_text`, `place_query`; reword the "no free-text column" descriptions to "picks columns (real-places adds free_text, place_query)")
- Modify: `src/lib/database.types.ts` (regenerated, never hand-edited)
- Modify: `scripts/db-cleanup.mjs`

## Steps
1. Start the DB (`scripts/cloud-supabase.sh --db-only` in a cloud session, or `npx supabase start` locally).
2. Write `supabase/tests/real_places.test.sql` (below), run `npx supabase test db`, and see it fail.
3. `npx supabase migration new real_places`; paste the SQL; `npx supabase migration up`.
4. Fix the two existing pgTAP files' `columns_are`; `npx supabase test db` green (all files).
5. Edit `scripts/db-cleanup.mjs`.
6. `npm run db:types`; `npm run check`; `npm test`.

## Tests
File `supabase/tests/real_places.test.sql`: `begin; … select plan(N); … select * from finish(); rollback;`. Use your own fixture ids (`a1a1a1a1-0000-0000-0000-00000000000x` for sessions, `b1b1b1b1-0000-0000-0000-00000000000x` for participants) and codes `PlacesTest0001`…; never assume an empty database; scope every count to your fixture ids. Fixtures:
- S1 = places session with area (`chip_set 'places'`, `area_text 'Koregaon Park, Pune'`, place id `'ChIJtest'`, bounds `18.53, 73.88, 18.55, 73.91`, `pool_status 'pending'`), with a creator C1 and a guest G1 and picks rows for both (`categories array['eat','parks','museums']` and `array['eat','drinks','games']`, `matched_ids` null);
- S2 = places session with no area (`chip_set 'places'`, all area null, `pool_status` null), with a creator C2 and picks `array['eat','drinks','coffee']`, `matched_ids` null;
- S3 = a classic session inserted **without** `chip_set` (it must default to `classic`).

A `cards8` jsonb literal of 8 valid cards (positions 1–8, distinct place ids, kinds from the list, ratings like 4.5) is used by the decide tests. Card 1 has `price_level 2, price_currency 'INR'`; card 2 has `price_level 3` and no `price_currency` key (Google gave no price range); the rest have `price_currency` null.

Schema and access:
1. `has_column` / `col_type_is` for `sessions.chip_set` (text, `col_not_null`, `col_default_is 'classic'`), `area_text`, `area_place_id`, `area_south`…`area_east` (double precision), `pool_status`, `pool_claimed_at` (timestamptz); `picks.free_text`, `picks.place_query`.
2. `columns_are('public','pool_cards', array['id','session_id','position','place_id','kind','name','short_area','rating','rating_count','price_level','price_currency','photo_name','photo_author_name','photo_author_uri','created_at'])` (AT37: no other Google field).
3. S3's `chip_set` is `'classic'` (R38).
4. `relrowsecurity` true and 0 policies on `pool_cards`.
5. `set local role anon`: `throws_ok` 42501 for `select * from public.pool_cards`, `select area_text from public.sessions`, `select free_text from public.picks`, `select public.fill_pick(...)`, `select public.decide_pool_built(...)`, `select public.decide_pool_fallback(...)`, `select public.erase_expired_pick_texts()`; the same for `authenticated`; `reset role`.

Session checks (each `throws_ok … '23514'`):
6. an area with `area_text` only (no place id / bounds);
7. `area_text` of 1 char and of 61 chars;
8. an area on a `chip_set 'classic'` session;
9. `area_south > area_north`;
10. `pool_status 'pending'` with no area; `pool_status` null with an area;
11. `pool_status 'other'`;
12. `chip_set 'other'`.
13. `lives_ok`: S1 and S2 inserts (already in fixtures, so assert they exist).

Picks checks:
14. `throws_ok 23514`: mixed sets `array['eat','chill','parks']`; 2 places chips; a duplicate `array['eat','eat','parks']`; `free_text` of 201 chars; `free_text = ''`; `place_query` of 41 chars.
15. `lives_ok`: a places set of 6 and a classic set of 3 (existing classic rows still valid).

`fill_pick` (AT11, AT12):
16. `select public.fill_pick(C1, '{}'::uuid[], 'Japanese food, somewhere cosy', 'japanese restaurant')` → `true`; C1's row has `matched_ids '{}'`, that `free_text` and that `place_query`.
17. A second `fill_pick(C1, …)` → `false`, and the row is unchanged (set-once on `matched_ids is null`).
18. `fill_pick(C2, '{}', 'secret', 'ramen')` (S2 has no pool) → `true`, but C2's `free_text` and `place_query` are null.

Pool claim and outcome (AT13, AT14, AT20):
19. `with u as (update public.sessions set pool_claimed_at = now() where id = S1 and pool_status = 'pending' and pool_claimed_at is null returning 1) select count(*)` → 1; a second identical statement → 0.
20. Fill G1 with text `'rooftop bar with Sam'` and query `'rooftop bar'`.
21. `decide_pool_built(S1, <7 cards>)` → `throws_ok 23514`; afterwards (still in the test transaction, since the function failed as one unit) S1 is `pending`, 0 `pool_cards` for S1, and C1/G1 still hold their text (nothing half-written).
22. `decide_pool_built(S1, cards8)` → `true`; then **in one select**: S1 `pool_status = 'built'`, 8 `pool_cards` for S1, and 0 picks of S1 with `free_text` or `place_query` not null (AT13). Also: S1's position-1 card has `price_currency = 'INR'` and its position-2 card has `price_level = 3` with `price_currency` null (the per-card currency is stored, and a missing one stays null).
23. `decide_pool_built(S1, cards8)` again → `false`; `decide_pool_fallback(S1)` → `false`; still 8 cards and `built` (decided once, AT20).
24. A new pending session S4 with two participants and texts: `decide_pool_fallback(S4)` → `true`; S4 `fallback`; texts and queries null (AT14); `decide_pool_built(S4, cards8)` → `false`, 0 cards.
25. `pool_cards` checks (`throws_ok 23514` on direct insert): position 9; rating 5.1; price_level 5; `price_currency 'inr'`, `'IN'` and `'INRR'`; a photo author without a photo name; `photo_author_uri 'http://x'`; kind `'cinema'`. `throws_ok 23505`: a duplicate position or place id in one session.

Swipes (AT39):
26. `lives_ok`: G1 swipes an S1 pool card (`insert into swipes (participant_id, activity_id, liked) select G1, id, true from pool_cards where session_id = S1 and position = 2`); C1 swipes a catalogue activity (position 1) too.
27. `throws_ok 23503`: C2 (session S2) swipes an S1 pool card; anyone swipes `gen_random_uuid()`.
28. The existing primary key still rejects a second swipe on the same pool card (`23505`).

Erase (AT15):
29. A session S5 expired 1 minute ago (`created_at = now() - interval '7 days 1 minute'`, `expires_at = now() - interval '1 minute'`), pending, with one participant whose pick holds text and query; and an S6 identical but not expired. `select public.erase_expired_pick_texts()` → ≥ 1; S5's pick text/query null; S6's unchanged; S5's `sessions` row still exists. Insert an `llm_calls` fixture row (as in `llm_calls.test.sql`) before the call, and check that it's still there afterwards.

Cascade (AT44):
30. `delete from public.sessions where id = S1` → 0 `pool_cards`, 0 participants, 0 picks and 0 swipes left for S1's fixtures.

## Done when
- [ ] `npx supabase test db` passes (all pgTAP files)
- [ ] `npm run db:types` produces no further diff after commit (`git diff --exit-code src/lib/database.types.ts`)
- [ ] `npm run check` and `npm test` pass
- [ ] `node --check scripts/db-cleanup.mjs`
- [ ] One commit on the feature branch: `T02: schema: places sessions, picks text, pool cards, card check, cleanup`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any TypeScript that reads or writes the new columns or calls the functions (T10–T14).
- Editing an applied migration.
- `npx supabase db push` to the hosted project (the user does it before merge).

## Notes / blocked reason
