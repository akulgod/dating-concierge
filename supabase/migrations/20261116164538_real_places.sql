-- Real places (.claude/features/real-places/spec.md).
-- Google content stored here is only place IDs (pool cards, area; cacheable indefinitely per the Places
-- policies) and the area's bounds (lat/lng, at most 30 days per Maps Service Specific Terms 14.3).
-- No names, ratings, prices, photos or attributions, ever (R29, D24).

-- 1. sessions: chip set (R8, R38), area (R3–R5, R48), pool state (R15, R23, R24).
alter table public.sessions
  add column chip_set text not null default 'classic' check (chip_set in ('classic', 'places')),
  add column area_text text check (area_text is null or char_length(area_text) between 2 and 60),
  add column area_place_id text check (area_place_id is null or char_length(area_place_id) <= 300 and area_place_id ~ '^[A-Za-z0-9_-]+$'),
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
  place_id text not null check (char_length(place_id) <= 300 and place_id ~ '^[A-Za-z0-9_-]+$'),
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
