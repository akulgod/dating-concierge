-- One-time plan save and move codes, stored as SHA-256 hashes, and the hourly per-seat tap limit.
create table public.plan_handoffs (
  code_hash text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  kind text not null check (kind in ('save', 'move')),
  participant_id uuid not null references public.participants(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index plan_handoffs_participant_idx on public.plan_handoffs (participant_id);
create index plan_handoffs_created_idx on public.plan_handoffs (created_at);
comment on table public.plan_handoffs is
  'One-time codes, hashed; deleted on use, with the seat, or by the daily purge.';

create table public.plan_handoff_taps (
  id bigint generated always as identity primary key,
  participant_id uuid not null references public.participants(id) on delete cascade,
  kind text not null check (kind in ('save', 'move')),
  created_at timestamptz not null default now()
);
create index plan_handoff_taps_seat_idx on public.plan_handoff_taps (participant_id, kind, created_at);

alter table public.plan_handoffs enable row level security;
alter table public.plan_handoff_taps enable row level security;
revoke all on public.plan_handoffs from anon, authenticated;
revoke all on public.plan_handoff_taps from anon, authenticated;

create function public.begin_plan_save(p_participant uuid, p_code_hash text) returns text
  language plpgsql volatile security invoker set search_path = '' as $$
begin
  if p_participant is null or p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid input' using errcode = '22023';
  end if;
  -- The row lock serialises taps of one seat.
  perform 1 from public.participants where id = p_participant for update;
  if not found then
    raise exception 'invalid input' using errcode = '22023';
  end if;
  if (select count(*) from public.plan_handoff_taps
        where participant_id = p_participant and kind = 'save'
          and created_at > pg_catalog.now() - interval '1 hour') >= 10 then
    return 'limited';
  end if;
  insert into public.plan_handoff_taps (participant_id, kind) values (p_participant, 'save');
  insert into public.plan_handoffs (code_hash, kind, participant_id) values (p_code_hash, 'save', p_participant);
  return 'ok';
end $$;

create function public.purge_plan_handoffs() returns integer
  language sql volatile security invoker set search_path = '' as $$
  with c as (delete from public.plan_handoffs
        where (kind = 'save' and created_at <= pg_catalog.now() - interval '10 minutes')
           or (kind = 'move' and created_at <= pg_catalog.now() - interval '60 seconds') returning 1),
  t as (delete from public.plan_handoff_taps
        where created_at <= pg_catalog.now() - interval '1 hour' returning 1)
  select ((select count(*) from c) + (select count(*) from t))::integer $$;

revoke execute on function public.begin_plan_save(uuid, text) from public, anon, authenticated;
revoke execute on function public.purge_plan_handoffs() from public, anon, authenticated;
grant execute on function public.begin_plan_save(uuid, text) to service_role;
grant execute on function public.purge_plan_handoffs() to service_role;
