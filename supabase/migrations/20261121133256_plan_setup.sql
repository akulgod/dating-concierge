-- Plan setup (.claude/features/plan-setup/spec.md).
-- occasion is null marks a pre-deploy session (R35). Minutes are since local midnight, with no date or zone (D14).
-- "Not sure yet" = all three time columns null. The columns are deleted with the session (R42).
alter table public.sessions
  add column occasion   text check (occasion in ('date','night_out','birthday','solo','family','hanging_out')),
  add column time_block text check (time_block in ('brunch','afternoon','dinner','night','late','custom')),
  add column time_start smallint check (time_start between 0 and 1410 and time_start % 30 = 0),
  add column time_end   smallint check (time_end   between 0 and 1410 and time_end   % 30 = 0);
alter table public.sessions
  add constraint sessions_time_all_or_none check (num_nulls(time_block, time_start, time_end) in (0, 3)),
  add constraint sessions_time_needs_occasion check (time_block is null or occasion is not null),
  add constraint sessions_time_window check (time_start is null or ((time_end - time_start + 1440) % 1440) between 60 and 720);

-- The setup answers never change after create (R35, AT12).
create function public.sessions_setup_immutable() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.occasion is distinct from old.occasion
    or new.time_block is distinct from old.time_block
    or new.time_start is distinct from old.time_start
    or new.time_end is distinct from old.time_end then
    raise exception 'session setup is immutable' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.sessions_setup_immutable() from public, anon, authenticated;

create trigger sessions_setup_immutable
  before update of occasion, time_block, time_start, time_end on public.sessions
  for each row execute function public.sessions_setup_immutable();
