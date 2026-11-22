-- Plan setup PR 2: groups of 1 to 6 (.claude/features/plan-setup/spec.md R10, R11, R35).
-- Existing rows become pairs through the default.
alter table public.sessions
  add column group_size smallint not null default 2 check (group_size between 1 and 6);

-- One creator per session; any number of guests, capped by the trigger below.
alter table public.participants drop constraint participants_session_id_role_key;
create unique index participants_one_creator on public.participants (session_id) where role = 'creator';
create index participants_session_id_idx on public.participants (session_id);

-- The row lock on the session serialises joins. Under READ COMMITTED the count runs after the
-- lock is granted, so it sees the winner's row (R11).
create function public.participants_capacity() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  v_size  smallint;
  v_count integer;
begin
  select s.group_size into v_size from public.sessions s where s.id = new.session_id for update;
  if not found then return new; end if; -- the foreign key rejects it
  select count(*) into v_count from public.participants p where p.session_id = new.session_id;
  if v_count >= v_size then
    raise exception 'session_full' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.participants_capacity() from public, anon, authenticated;

create trigger participants_capacity
  before insert or update of session_id on public.participants
  for each row execute function public.participants_capacity();

-- The group size never changes after create either (AT12).
create or replace function public.sessions_setup_immutable() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.occasion is distinct from old.occasion
    or new.time_block is distinct from old.time_block
    or new.time_start is distinct from old.time_start
    or new.time_end is distinct from old.time_end
    or new.group_size is distinct from old.group_size then
    raise exception 'session setup is immutable' using errcode = '23514';
  end if;
  return new;
end $$;

drop trigger sessions_setup_immutable on public.sessions;
create trigger sessions_setup_immutable
  before update of occasion, time_block, time_start, time_end, group_size on public.sessions
  for each row execute function public.sessions_setup_immutable();
