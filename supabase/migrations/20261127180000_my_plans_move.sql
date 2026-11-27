-- Seat moves: hashes of replaced seat tokens, the owner-checked move code and its one-time redeem.
create table public.moved_tokens (
  session_id uuid not null references public.sessions(id) on delete cascade,
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  primary key (session_id, token_hash)
);
comment on table public.moved_tokens is
  'Hashes of replaced seat tokens; a browser still holding one sees the moved screen; deleted only with the session.';
alter table public.moved_tokens enable row level security;
revoke all on public.moved_tokens from anon, authenticated;

create function public.begin_seat_move(p_user uuid, p_plan uuid, p_code_hash text)
  returns table(result text, session_id uuid, code text)
  language plpgsql volatile security invoker set search_path = '' as $$
declare
  v record;
begin
  if p_user is null or p_plan is null or p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid input' using errcode = '22023';
  end if;
  select sp.participant_id as pid, s.id as sid, s.code as scode, s.expires_at as exp
    into v
    from public.saved_plans sp
    join public.participants p on p.id = sp.participant_id
    join public.sessions s on s.id = p.session_id
    where sp.id = p_plan and sp.user_id = p_user;
  if not found or v.exp <= pg_catalog.now() then
    return query select 'invalid'::text, null::uuid, null::text;
    return;
  end if;
  -- The row lock serialises taps of one seat.
  perform 1 from public.participants where id = v.pid for update;
  if (select count(*) from public.plan_handoff_taps t
        where t.participant_id = v.pid and t.kind = 'move'
          and t.created_at > pg_catalog.now() - interval '1 hour') >= 5 then
    return query select 'limited'::text, null::uuid, null::text;
    return;
  end if;
  insert into public.plan_handoff_taps (participant_id, kind) values (v.pid, 'move');
  insert into public.plan_handoffs (code_hash, kind, participant_id) values (p_code_hash, 'move', v.pid);
  return query select 'ok'::text, v.sid, v.scode;
end $$;

create function public.redeem_seat_move(p_session uuid, p_code_hash text, p_caller_hash text, p_new_hash text)
  returns text
  language plpgsql volatile security invoker set search_path = '' as $$
declare
  v_pid uuid;
  v_old text;
  v_exp timestamptz;
begin
  if p_session is null or p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$'
     or p_new_hash is null or p_new_hash !~ '^[0-9a-f]{64}$'
     or (p_caller_hash is not null and p_caller_hash !~ '^[0-9a-f]{64}$') then
    raise exception 'invalid input' using errcode = '22023';
  end if;
  delete from public.plan_handoffs h using public.participants p
    where h.code_hash = p_code_hash and h.kind = 'move' and h.participant_id = p.id
      and p.session_id = p_session
      and h.created_at > pg_catalog.now() - interval '60 seconds'
    returning h.participant_id into v_pid;
  if v_pid is null then
    return 'invalid';
  end if;
  select s.expires_at into v_exp from public.sessions s where s.id = p_session;
  if not found or v_exp <= pg_catalog.now() then
    return 'invalid';
  end if;
  select p.token_hash into v_old from public.participants p where p.id = v_pid for update;
  if p_caller_hash = v_old then
    return 'same';
  end if;
  if p_caller_hash is not null and exists (
    select 1 from public.participants p where p.session_id = p_session and p.token_hash = p_caller_hash) then
    return 'own_seat';
  end if;
  insert into public.moved_tokens (session_id, token_hash) values (p_session, v_old) on conflict do nothing;
  update public.participants set token_hash = p_new_hash where id = v_pid;
  return 'moved';
end $$;

revoke execute on function public.begin_seat_move(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.redeem_seat_move(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.begin_seat_move(uuid, uuid, text) to service_role;
grant execute on function public.redeem_seat_move(uuid, text, text, text) to service_role;
