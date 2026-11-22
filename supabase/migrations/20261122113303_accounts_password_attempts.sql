-- accounts spec R39, A11; plan P7. Fallback limit on password sign-ins: at most 10 failures per email per 15 minutes.
-- No IP, no email: key_hash is an HMAC keyed by a server secret.
create table public.password_attempts (
  id bigint generated always as identity primary key,
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),  -- HMAC-SHA256 hex of the normalised email
  attempted_at timestamptz not null default now()
);
create index password_attempts_key_time_idx on public.password_attempts (key_hash, attempted_at);
create index password_attempts_time_idx on public.password_attempts (attempted_at);
alter table public.password_attempts enable row level security;
revoke all on public.password_attempts from anon, authenticated;

create function public.begin_password_attempt(p_key text) returns bigint
  language plpgsql volatile security invoker set search_path = '' as $$
declare v_id bigint;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid key' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_key, 0));
  delete from public.password_attempts where attempted_at <= pg_catalog.now() - interval '15 minutes';
  if (select count(*) from public.password_attempts where key_hash = p_key) >= 10 then
    return null;
  end if;
  insert into public.password_attempts (key_hash) values (p_key) returning id into v_id;
  return v_id;
end $$;

create function public.forget_password_attempt(p_id bigint) returns void
  language sql volatile security invoker set search_path = ''
  as $$ delete from public.password_attempts where id = p_id $$;

create function public.purge_old_password_attempts() returns integer
  language sql volatile security invoker set search_path = ''
  as $$ with d as (delete from public.password_attempts
        where attempted_at <= pg_catalog.now() - interval '15 minutes' returning 1)
        select count(*)::integer from d $$;

revoke execute on function public.begin_password_attempt(text) from public, anon, authenticated;
revoke execute on function public.forget_password_attempt(bigint) from public, anon, authenticated;
revoke execute on function public.purge_old_password_attempts() from public, anon, authenticated;
grant execute on function public.begin_password_attempt(text) to service_role;
grant execute on function public.forget_password_attempt(bigint) to service_role;
grant execute on function public.purge_old_password_attempts() to service_role;
