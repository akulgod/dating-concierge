-- Account-owned friend and group profiles: a name and a small set of interest ids, nothing else.

-- A profile name is 1 to 30 characters with no control characters or angle brackets, no
-- contact-like content (@, http, www., 7 or more digits in a row), no edge or doubled spaces.
create function public.profile_name_ok(n text) returns boolean
  language sql immutable security invoker set search_path = ''
  as $$ select coalesce(
    pg_catalog.char_length(n) between 1 and 30
    and n !~ '[[:cntrl:]<>]'
    and n !~* '(@|http|www\.)'
    and n !~ '[0-9]{7}'
    and n = pg_catalog.btrim(n, ' ')
    and pg_catalog.strpos(n, '  ') = 0,
    false) $$;

create table public.account_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('friend', 'group')),
  name text not null check (public.profile_name_ok(name)),
  name_key text not null check (pg_catalog.char_length(name_key) between 1 and 120),
  interests text[] not null check (public.interest_ids_ok(interests)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Names are unique per account and kind, compared by a key the server computes.
create unique index account_profiles_name_unique on public.account_profiles (user_id, kind, name_key);
alter table public.account_profiles enable row level security;
revoke all on public.account_profiles from anon, authenticated;

-- Creates a profile unless the account is at its limit for that kind (20 friends, 10 groups)
-- or already has one with the same name key. Serialised per account so limits hold under races.
create function public.create_account_profile(p_user uuid, p_kind text, p_name text, p_name_key text, p_interests text[])
  returns text
  language plpgsql volatile security invoker set search_path = '' as $$
declare
  v_limit integer;
begin
  if p_user is null then
    raise exception 'invalid user' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account_profiles:' || p_user::text, 0));
  v_limit := case p_kind when 'friend' then 20 when 'group' then 10 else 0 end;
  if (select pg_catalog.count(*) from public.account_profiles where user_id = p_user and kind = p_kind) >= v_limit then
    return 'limit';
  end if;
  if exists (select 1 from public.account_profiles where user_id = p_user and kind = p_kind and name_key = p_name_key) then
    return 'duplicate';
  end if;
  insert into public.account_profiles (user_id, kind, name, name_key, interests)
  values (p_user, p_kind, p_name, p_name_key, p_interests);
  return 'created';
end $$;

-- Edits the name and interests of one of the caller's own profiles; the kind never changes.
create function public.update_account_profile(p_user uuid, p_id uuid, p_name text, p_name_key text, p_interests text[])
  returns text
  language plpgsql volatile security invoker set search_path = '' as $$
declare
  v_kind text;
begin
  if p_user is null then
    raise exception 'invalid user' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account_profiles:' || p_user::text, 0));
  select kind into v_kind from public.account_profiles where id = p_id and user_id = p_user for update;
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

revoke execute on function public.profile_name_ok(text) from public, anon, authenticated;
revoke execute on function public.create_account_profile(uuid, text, text, text, text[]) from public, anon, authenticated;
revoke execute on function public.update_account_profile(uuid, uuid, text, text, text[]) from public, anon, authenticated;
grant execute on function public.profile_name_ok(text) to service_role;
grant execute on function public.create_account_profile(uuid, text, text, text, text[]) to service_role;
grant execute on function public.update_account_profile(uuid, uuid, text, text, text[]) to service_role;
