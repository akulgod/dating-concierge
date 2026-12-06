-- Profiles can be waiting asks (no interests yet) or filled in by a friend through a shared link.
alter table public.account_profiles
  add column source text not null default 'holder' check (source in ('holder', 'link'));
alter table public.account_profiles drop constraint account_profiles_interests_check;
alter table public.account_profiles alter column interests drop not null;
-- Only a link row may wait without interests; every other row needs a valid interest set.
alter table public.account_profiles add constraint account_profiles_interests_check
  check ((interests is null and source = 'link') or public.interest_ids_ok(interests));
-- Link rows are always friends.
alter table public.account_profiles add constraint account_profiles_link_is_friend
  check (source = 'holder' or kind = 'friend');

-- One share link per waiting or link-filled friend; only the hash of the code is stored.
create table public.profile_links (
  profile_id uuid primary key references public.account_profiles(id) on delete cascade,
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index profile_links_expires_idx on public.profile_links (expires_at);

-- One row per use of a link, for rate limiting.
create table public.profile_link_taps (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.account_profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index profile_link_taps_profile_idx on public.profile_link_taps (profile_id, created_at);
create index profile_link_taps_created_idx on public.profile_link_taps (created_at);

alter table public.profile_links enable row level security;
alter table public.profile_link_taps enable row level security;
revoke all on public.profile_links from anon, authenticated;
revoke all on public.profile_link_taps from anon, authenticated;

-- Lists the account's profiles with whether each has a live link.
create function public.list_account_profiles(p_user uuid)
  returns table (id uuid, kind text, name text, interests text[], source text, link_valid boolean)
  language sql stable security invoker set search_path = '' as $$
  select p.id, p.kind, p.name, p.interests, p.source,
         exists (select 1 from public.profile_links l where l.profile_id = p.id and l.expires_at > pg_catalog.now())
    from public.account_profiles p where p.user_id = p_user;
$$;

-- Adds a waiting friend with a 30-day link, under the same name and count limits as other friends
-- plus a cap of 5 waiting asks.
create function public.create_profile_ask(p_user uuid, p_name text, p_name_key text, p_code_hash text)
  returns text
  language plpgsql volatile security invoker set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_user is null then
    raise exception 'invalid user' using errcode = '22023';
  end if;
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid code hash' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account_profiles:' || p_user::text, 0));
  if (select pg_catalog.count(*) from public.account_profiles where user_id = p_user and kind = 'friend') >= 20 then
    return 'limit';
  end if;
  if (select pg_catalog.count(*) from public.account_profiles
       where user_id = p_user and source = 'link' and interests is null) >= 5 then
    return 'waiting_limit';
  end if;
  if exists (select 1 from public.account_profiles where user_id = p_user and kind = 'friend' and name_key = p_name_key) then
    return 'duplicate';
  end if;
  insert into public.account_profiles (user_id, kind, name, name_key, interests, source)
  values (p_user, 'friend', p_name, p_name_key, null, 'link')
  returning id into v_id;
  insert into public.profile_links (profile_id, code_hash, expires_at)
  values (v_id, p_code_hash, pg_catalog.now() + interval '30 days');
  return 'created';
end $$;

-- Replaces the link of one of the caller's link friends with a fresh 30-day one and resets its taps.
create function public.renew_profile_link(p_user uuid, p_id uuid, p_code_hash text)
  returns text
  language plpgsql volatile security invoker set search_path = '' as $$
begin
  if p_user is null then
    raise exception 'invalid user' using errcode = '22023';
  end if;
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid code hash' using errcode = '22023';
  end if;
  perform 1 from public.account_profiles where id = p_id and user_id = p_user and source = 'link' for update;
  if not found then
    return 'not_found';
  end if;
  delete from public.profile_link_taps where profile_id = p_id;
  insert into public.profile_links (profile_id, code_hash, expires_at)
  values (p_id, p_code_hash, pg_catalog.now() + interval '30 days')
  on conflict (profile_id) do update
    set code_hash = excluded.code_hash, expires_at = excluded.expires_at, created_at = pg_catalog.now();
  return 'renewed';
end $$;

-- Removes the link of one of the caller's link friends; the profile stays.
create function public.stop_profile_link(p_user uuid, p_id uuid)
  returns text
  language plpgsql volatile security invoker set search_path = '' as $$
begin
  if p_user is null then
    raise exception 'invalid user' using errcode = '22023';
  end if;
  perform 1 from public.account_profiles where id = p_id and user_id = p_user and source = 'link' for update;
  if not found then
    return 'not_found';
  end if;
  delete from public.profile_links where profile_id = p_id;
  return 'stopped';
end $$;

-- Renames a link friend who has already filled in their interests, leaving the interests alone.
create function public.rename_account_profile(p_user uuid, p_id uuid, p_name text, p_name_key text)
  returns text
  language plpgsql volatile security invoker set search_path = '' as $$
begin
  if p_user is null then
    raise exception 'invalid user' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account_profiles:' || p_user::text, 0));
  perform 1 from public.account_profiles
   where id = p_id and user_id = p_user and source = 'link' and interests is not null for update;
  if not found then
    return 'not_found';
  end if;
  if exists (select 1 from public.account_profiles
             where user_id = p_user and kind = 'friend' and name_key = p_name_key and id <> p_id) then
    return 'duplicate';
  end if;
  update public.account_profiles
     set name = p_name, name_key = p_name_key, updated_at = pg_catalog.now()
   where id = p_id and user_id = p_user;
  return 'renamed';
end $$;

-- The holder edits only profiles they made themselves; a link row answers not_found.
create or replace function public.update_account_profile(p_user uuid, p_id uuid, p_name text, p_name_key text, p_interests text[])
  returns text
  language plpgsql volatile security invoker set search_path = '' as $$
declare
  v_kind text;
begin
  if p_user is null then
    raise exception 'invalid user' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account_profiles:' || p_user::text, 0));
  select kind into v_kind from public.account_profiles
   where id = p_id and user_id = p_user and source = 'holder' for update;
  if not found then
    return 'not_found';
  end if;
  if exists (select 1 from public.account_profiles
             where user_id = p_user and kind = v_kind and name_key = p_name_key and id <> p_id) then
    return 'duplicate';
  end if;
  update public.account_profiles
     set name = p_name, name_key = p_name_key, interests = p_interests, updated_at = pg_catalog.now()
   where id = p_id and user_id = p_user;
  return 'updated';
end $$;

revoke execute on function public.list_account_profiles(uuid) from public, anon, authenticated;
revoke execute on function public.create_profile_ask(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.renew_profile_link(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.stop_profile_link(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.rename_account_profile(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.list_account_profiles(uuid) to service_role;
grant execute on function public.create_profile_ask(uuid, text, text, text) to service_role;
grant execute on function public.renew_profile_link(uuid, uuid, text) to service_role;
grant execute on function public.stop_profile_link(uuid, uuid) to service_role;
grant execute on function public.rename_account_profile(uuid, uuid, text, text) to service_role;
