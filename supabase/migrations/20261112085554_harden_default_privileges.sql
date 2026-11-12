-- Deny by default: Supabase grants new public tables/functions to anon and
-- authenticated automatically. Turn that off so nothing is reachable from the
-- browser unless a migration grants it explicitly. The app talks to the
-- database only from the server with the secret key (service_role).
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated, public;
