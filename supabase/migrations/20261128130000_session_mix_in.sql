-- Unnamed interest sets for a solo session; erased when the deck is built or the pool is decided.

create function public.mix_in_ok(m jsonb) returns boolean
  language sql immutable security invoker set search_path = ''
  as $$ select coalesce(
    case when pg_catalog.jsonb_typeof(m) = 'array' and pg_catalog.jsonb_array_length(m) between 1 and 5 then
      (select pg_catalog.bool_and(
        case when pg_catalog.jsonb_typeof(s) = 'array' and pg_catalog.jsonb_array_length(s) between 1 and 6 then
          (select pg_catalog.bool_and(
                    pg_catalog.jsonb_typeof(x) = 'string' and (x #>> '{}') ~ '^[a-z][a-z0-9_]{0,31}$')
                  and pg_catalog.count(distinct x) = pg_catalog.count(*)
             from pg_catalog.jsonb_array_elements(s) as x)
        else false end)
       from pg_catalog.jsonb_array_elements(m) as s)
    else false end,
    false) $$;

alter table public.sessions add column mix_in jsonb;
alter table public.sessions add constraint sessions_mix_in_ok
  check (mix_in is null or (group_size = 1 and public.mix_in_ok(mix_in)));

create function public.sessions_mix_in_erase_only() returns trigger
  language plpgsql security invoker set search_path = ''
  as $$
  begin
    if new.mix_in is not null and new.mix_in is distinct from old.mix_in then
      raise exception 'mix-ins can only be erased' using errcode = '23514';
    end if;
    return new;
  end $$;

create trigger sessions_mix_in_erase_only
  before update of mix_in on public.sessions
  for each row execute function public.sessions_mix_in_erase_only();

-- Sets a participant's deck once; erases the session's mix-ins in the same transaction unless a pool is pending.
create function public.set_participant_deck(p_participant_id uuid, p_deck uuid[]) returns boolean
  language plpgsql volatile security invoker set search_path = ''
  as $$
  declare v_session uuid; v_status text; v_set boolean;
  begin
    select s.id, s.pool_status into v_session, v_status
      from public.sessions s join public.participants p on p.session_id = s.id
      where p.id = p_participant_id for update of s;
    update public.picks set deck = p_deck where participant_id = p_participant_id and deck is null;
    v_set := found;
    if v_set and v_status is distinct from 'pending' then
      update public.sessions set mix_in = null where id = v_session and mix_in is not null;
    end if;
    return v_set;
  end $$;

create or replace function public.decide_pool_built(p_session_id uuid, p_cards jsonb)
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
    update public.sessions set pool_status = 'built', mix_in = null where id = p_session_id;
    update public.picks set free_text = null, place_query = null
      where participant_id in (select id from public.participants where session_id = p_session_id);
    return true;
  end $$;

create or replace function public.decide_pool_fallback(p_session_id uuid)
  returns boolean language plpgsql volatile security invoker set search_path = ''
  as $$
  declare v_status text;
  begin
    select pool_status into v_status from public.sessions where id = p_session_id for update;
    if v_status is distinct from 'pending' then return false; end if;
    update public.sessions set pool_status = 'fallback', mix_in = null where id = p_session_id;
    update public.picks set free_text = null, place_query = null
      where participant_id in (select id from public.participants where session_id = p_session_id);
    return true;
  end $$;

revoke execute on function public.mix_in_ok(jsonb), public.sessions_mix_in_erase_only(),
  public.set_participant_deck(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.mix_in_ok(jsonb), public.set_participant_deck(uuid, uuid[]) to service_role;
revoke execute on function public.decide_pool_built(uuid, jsonb), public.decide_pool_fallback(uuid)
  from public, anon, authenticated;
grant execute on function public.decide_pool_built(uuid, jsonb), public.decide_pool_fallback(uuid) to service_role;
