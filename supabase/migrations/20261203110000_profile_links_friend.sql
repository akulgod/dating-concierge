-- The friend's side of a shared link: everything works from the hash of the code alone, and an
-- unknown, malformed, expired or stopped link always answers 'gone'.

create function public.check_profile_link(p_code_hash text)
  returns boolean
  language sql stable security invoker set search_path = '' as $$
  select coalesce(p_code_hash ~ '^[0-9a-f]{64}$', false)
     and exists (select 1 from public.profile_links l
                  where l.code_hash = p_code_hash and l.expires_at > pg_catalog.now());
$$;

-- Saves the friend's interests, at most 10 times per hour per profile.
create function public.save_profile_link(p_code_hash text, p_interests text[])
  returns table (outcome text, valid_until timestamptz)
  language plpgsql volatile security invoker set search_path = '' as $$
declare
  v_profile uuid;
  v_until timestamptz;
begin
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then
    return query select 'gone'::text, null::timestamptz;
    return;
  end if;
  select l.profile_id, l.expires_at into v_profile, v_until
    from public.profile_links l
   where l.code_hash = p_code_hash and l.expires_at > pg_catalog.now()
     for update;
  if not found then
    return query select 'gone'::text, null::timestamptz;
    return;
  end if;
  if (select pg_catalog.count(*) from public.profile_link_taps t
       where t.profile_id = v_profile and t.created_at > pg_catalog.now() - interval '1 hour') >= 10 then
    return query select 'limited'::text, null::timestamptz;
    return;
  end if;
  insert into public.profile_link_taps (profile_id) values (v_profile);
  update public.account_profiles p
     set interests = p_interests, updated_at = pg_catalog.now()
   where p.id = v_profile and p.source = 'link';
  return query select 'saved'::text, v_until;
end $$;

-- Deletes the friend's profile with its link and taps. Never rate-limited: it ends the link.
create function public.remove_profile_link(p_code_hash text)
  returns text
  language plpgsql volatile security invoker set search_path = '' as $$
declare
  v_profile uuid;
begin
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then
    return 'gone';
  end if;
  select l.profile_id into v_profile
    from public.profile_links l
   where l.code_hash = p_code_hash and l.expires_at > pg_catalog.now()
     for update;
  if not found then
    return 'gone';
  end if;
  delete from public.account_profiles p where p.id = v_profile and p.source = 'link';
  return 'removed';
end $$;

-- Deletes expired links and hour-old taps; waiting profile rows stay.
create function public.purge_profile_links()
  returns integer
  language sql volatile security invoker set search_path = '' as $$
  with l as (delete from public.profile_links where expires_at <= pg_catalog.now() returning 1),
       t as (delete from public.profile_link_taps where created_at <= pg_catalog.now() - interval '1 hour' returning 1)
  select ((select pg_catalog.count(*) from l) + (select pg_catalog.count(*) from t))::integer;
$$;

revoke execute on function public.check_profile_link(text) from public, anon, authenticated;
revoke execute on function public.save_profile_link(text, text[]) from public, anon, authenticated;
revoke execute on function public.remove_profile_link(text) from public, anon, authenticated;
revoke execute on function public.purge_profile_links() from public, anon, authenticated;
grant execute on function public.check_profile_link(text) to service_role;
grant execute on function public.save_profile_link(text, text[]) to service_role;
grant execute on function public.remove_profile_link(text) to service_role;
grant execute on function public.purge_profile_links() to service_role;
