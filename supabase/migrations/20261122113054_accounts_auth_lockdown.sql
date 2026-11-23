-- Accounts auth lockdown (accounts spec R6, R13, R14; plan P4-P6).
-- 1. before_user_created hook: public sign-up is closed; only a Google
--    sign-in (linking to an owner-created user skips the hook) may pass.
--    Admin create (dashboard Add user) never calls the hook (T01, variant H1).
-- 2. Google's photo never stays in auth.users / auth.identities.
-- 3. Google's tokens never stay in auth.flow_state.

create function public.hook_before_user_created(event jsonb) returns jsonb
  language sql stable security invoker set search_path = ''
  as $$ select case
    when coalesce((event->'user'->>'is_anonymous')::boolean, false)
      then '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb
    when event->'user'->'app_metadata'->>'provider' = 'google'
      then '{}'::jsonb
    else '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb
  end $$;
revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;

create function public.strip_user_photo() returns trigger
  language plpgsql security invoker set search_path = '' as $$
begin
  if new.raw_user_meta_data is not null then
    new.raw_user_meta_data := new.raw_user_meta_data - 'avatar_url' - 'picture';
  end if;
  return new;
end $$;
create trigger strip_user_photo before insert or update on auth.users
  for each row execute function public.strip_user_photo();

create function public.strip_identity_photo() returns trigger
  language plpgsql security invoker set search_path = '' as $$
begin
  if new.identity_data is not null then
    new.identity_data := new.identity_data - 'avatar_url' - 'picture';
  end if;
  return new;
end $$;
create trigger strip_identity_photo before insert or update on auth.identities
  for each row execute function public.strip_identity_photo();

create function public.drop_flow_provider_tokens() returns trigger
  language plpgsql security invoker set search_path = '' as $$
begin
  new.provider_access_token := null;
  new.provider_refresh_token := null;
  return new;
end $$;
create trigger drop_flow_provider_tokens before insert or update on auth.flow_state
  for each row execute function public.drop_flow_provider_tokens();

revoke execute on function public.strip_user_photo(), public.strip_identity_photo(),
  public.drop_flow_provider_tokens() from public, anon, authenticated;
