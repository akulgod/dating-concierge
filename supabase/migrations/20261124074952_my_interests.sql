-- my-interests R18–R21: one row per account, the selected interest ids only (no email, name, text,
-- timestamps or session reference). The server checks ids against the current list (core/interests.ts);
-- the database pins only the shape, so retiring an option later (R14) needs no data rewrite.
create function public.interest_ids_ok(a text[]) returns boolean
  language sql immutable security invoker set search_path = ''
  as $$ select coalesce(
    pg_catalog.array_ndims(a) = 1
    and pg_catalog.cardinality(a) between 1 and 6
    and (select pg_catalog.bool_and(x is not null and x ~ '^[a-z][a-z0-9_]{0,31}$')
                and count(distinct x) = count(*)
           from pg_catalog.unnest(a) as x),
    false) $$;

create table public.account_interests (
  user_id uuid not null primary key references auth.users(id) on delete cascade,
  interests text[] not null check (public.interest_ids_ok(interests))
);
alter table public.account_interests enable row level security;
revoke all on public.account_interests from anon, authenticated;

-- One statement per save: empty or null array → delete the row (R10); otherwise upsert (R9, R13 last wins).
create function public.set_account_interests(p_user uuid, p_interests text[]) returns void
  language plpgsql volatile security invoker set search_path = '' as $$
begin
  if p_user is null then
    raise exception 'invalid user' using errcode = '22023';
  end if;
  if p_interests is null or pg_catalog.cardinality(p_interests) = 0 then
    delete from public.account_interests where user_id = p_user;
  else
    insert into public.account_interests (user_id, interests) values (p_user, p_interests)
      on conflict (user_id) do update set interests = excluded.interests;
  end if;
end $$;

revoke execute on function public.interest_ids_ok(text[]) from public, anon, authenticated;
revoke execute on function public.set_account_interests(uuid, text[]) from public, anon, authenticated;
grant execute on function public.interest_ids_ok(text[]) to service_role;
grant execute on function public.set_account_interests(uuid, text[]) to service_role;
