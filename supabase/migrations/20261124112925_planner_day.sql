-- Planner (.claude/features/planner/spec.md R29, R31, R35): the optional plan day, a calendar date
-- with no time or zone (A5). Null = no day ("Not sure yet" on Which day?, untimed, or created before this).
alter table public.sessions add column plan_day date;
alter table public.sessions
  add constraint sessions_day_needs_time check (plan_day is null or time_block is not null);

create or replace function public.sessions_setup_immutable() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.occasion is distinct from old.occasion
    or new.time_block is distinct from old.time_block
    or new.time_start is distinct from old.time_start
    or new.time_end is distinct from old.time_end
    or new.group_size is distinct from old.group_size
    or new.plan_day is distinct from old.plan_day then
    raise exception 'session setup is immutable' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.sessions_setup_immutable() from public, anon, authenticated;

drop trigger sessions_setup_immutable on public.sessions;
create trigger sessions_setup_immutable
  before update of occasion, time_block, time_start, time_end, group_size, plan_day on public.sessions
  for each row execute function public.sessions_setup_immutable();
