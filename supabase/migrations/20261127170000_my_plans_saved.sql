-- Saved plans (account-owned), the Show-matches request limit, and the functions that redeem a save
-- code, record final matches and enforce the limit.
create function public.plan_match_ids_ok(a text[]) returns boolean
  language sql immutable security invoker set search_path = ''
  as $$ select coalesce(pg_catalog.array_ndims(a), 1) = 1
    and pg_catalog.cardinality(a) <= 30
    and not exists (select 1 from pg_catalog.unnest(a) as x
                     where x is null or x !~ '^[A-Za-z0-9_-]{1,255}$') $$;

create table public.saved_plans (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  participant_id uuid unique references public.participants(id) on delete set null,
  saved_at       timestamptz not null default now(),
  occasion   text check (occasion in ('date','night_out','birthday','solo','family','hanging_out')),
  time_block text check (time_block in ('brunch','afternoon','dinner','night','late','custom')),
  time_start smallint check (time_start between 0 and 1410 and time_start % 30 = 0),
  time_end   smallint check (time_end   between 0 and 1410 and time_end   % 30 = 0),
  plan_day   date,
  group_size smallint not null check (group_size between 1 and 6),
  match_source text check (match_source in ('catalogue','places')),
  match_ids    text[] check (match_ids is null or public.plan_match_ids_ok(match_ids)),
  match_kinds  text[] check (match_kinds is null or match_kinds <@ array['restaurant','bar','cafe','bowling_alley','arcade','escape_room','park','museum']::text[]),
  check (num_nulls(time_block, time_start, time_end) in (0, 3)),
  check ((match_source is null and match_ids is null and match_kinds is null)
      or (match_source = 'catalogue' and match_ids is not null and match_kinds is null)
      or (match_source = 'places' and match_ids is not null and match_kinds is not null
          and cardinality(match_kinds) = cardinality(match_ids)))
);
create index saved_plans_user_idx on public.saved_plans (user_id, saved_at desc);
comment on table public.saved_plans is
  'Account-owned. No email, name, area text, Google content other than place IDs, counts, swipes, picks or other participants. match_ids null = results not final; empty array = no match.';

create table public.plan_match_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index plan_match_requests_user_idx on public.plan_match_requests (user_id, created_at);

alter table public.saved_plans enable row level security;
alter table public.plan_match_requests enable row level security;
revoke all on public.saved_plans from anon, authenticated;
revoke all on public.plan_match_requests from anon, authenticated;

create function public.redeem_plan_save(p_code_hash text, p_user uuid)
  returns table(result text, session_id uuid)
  language plpgsql volatile security invoker set search_path = '' as $$
declare
  v_pid uuid;
  v_s record;
  v_owner uuid;
  v_new uuid;
begin
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' or p_user is null then
    raise exception 'invalid input' using errcode = '22023';
  end if;
  delete from public.plan_handoffs h
    where h.code_hash = p_code_hash and h.kind = 'save'
      and h.created_at > pg_catalog.now() - interval '10 minutes'
    returning h.participant_id into v_pid;
  if v_pid is null then
    return query select 'invalid'::text, null::uuid;
    return;
  end if;
  select s.id, s.expires_at, s.occasion, s.time_block, s.time_start, s.time_end, s.plan_day, s.group_size
    into v_s
    from public.participants p join public.sessions s on s.id = p.session_id
    where p.id = v_pid;
  if not found or v_s.expires_at <= pg_catalog.now() then
    return query select 'invalid'::text, null::uuid;
    return;
  end if;
  select sp.user_id into v_owner from public.saved_plans sp where sp.participant_id = v_pid for update;
  if not found then
    insert into public.saved_plans (user_id, participant_id, occasion, time_block, time_start, time_end, plan_day, group_size)
      values (p_user, v_pid, v_s.occasion, v_s.time_block, v_s.time_start, v_s.time_end, v_s.plan_day, v_s.group_size)
      on conflict (participant_id) do nothing
      returning id into v_new;
    if v_new is not null then
      return query select 'saved'::text, v_s.id;
      return;
    end if;
    select sp.user_id into v_owner from public.saved_plans sp where sp.participant_id = v_pid;
  end if;
  if v_owner = p_user then
    return query select 'already'::text, v_s.id;
  else
    return query select 'invalid'::text, null::uuid;
  end if;
end $$;

create function public.plan_snapshot_pending(p_session uuid) returns boolean
  language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from public.saved_plans sp
                   join public.participants p on p.id = sp.participant_id
                  where p.session_id = p_session and sp.match_ids is null) $$;

create function public.record_plan_matches(p_session uuid, p_source text, p_ids text[], p_kinds text[])
  returns integer
  language plpgsql volatile security invoker set search_path = '' as $$
declare
  n integer;
begin
  update public.saved_plans sp
     set match_source = p_source, match_ids = p_ids, match_kinds = p_kinds
    from public.participants p
   where sp.participant_id = p.id and p.session_id = p_session and sp.match_ids is null;
  get diagnostics n = row_count;
  return n;
end $$;

create function public.begin_plan_match_request(p_user uuid) returns boolean
  language plpgsql volatile security invoker set search_path = '' as $$
begin
  if p_user is null then
    raise exception 'invalid input' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text, 0));
  if (select count(*) from public.plan_match_requests
       where user_id = p_user and created_at > pg_catalog.now() - interval '1 hour') >= 20 then
    return false;
  end if;
  insert into public.plan_match_requests (user_id) values (p_user);
  return true;
end $$;

create or replace function public.purge_plan_handoffs() returns integer
  language sql volatile security invoker set search_path = '' as $$
  with c as (delete from public.plan_handoffs
        where (kind = 'save' and created_at <= pg_catalog.now() - interval '10 minutes')
           or (kind = 'move' and created_at <= pg_catalog.now() - interval '60 seconds') returning 1),
  t as (delete from public.plan_handoff_taps
        where created_at <= pg_catalog.now() - interval '1 hour' returning 1),
  m as (delete from public.plan_match_requests
        where created_at <= pg_catalog.now() - interval '1 hour' returning 1)
  select ((select count(*) from c) + (select count(*) from t) + (select count(*) from m))::integer $$;

revoke execute on function public.plan_match_ids_ok(text[]) from public, anon, authenticated;
revoke execute on function public.redeem_plan_save(text, uuid) from public, anon, authenticated;
revoke execute on function public.plan_snapshot_pending(uuid) from public, anon, authenticated;
revoke execute on function public.record_plan_matches(uuid, text, text[], text[]) from public, anon, authenticated;
revoke execute on function public.begin_plan_match_request(uuid) from public, anon, authenticated;
grant execute on function public.plan_match_ids_ok(text[]) to service_role;
grant execute on function public.redeem_plan_save(text, uuid) to service_role;
grant execute on function public.plan_snapshot_pending(uuid) to service_role;
grant execute on function public.record_plan_matches(uuid, text, text[], text[]) to service_role;
grant execute on function public.begin_plan_match_request(uuid) to service_role;
