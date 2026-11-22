# Accounts: implementation plan

Spec: ./spec.md (must be `Status: approved`)
Status: building <!-- draft → approved (user only) → building → done -->

## Base
On top of the current branch (plan-setup, area-autocomplete). Builds on, unchanged unless a task says so:
- `db()` (`src/lib/db/client.ts`, secret-key client; the only reader of `SUPABASE_SECRET_KEY` in `src/`)
- `logEvent` / `LogEvent` (`src/lib/core/log-event.ts`)
- `maskAnalyticsUrl` (`src/lib/core/mask-analytics-url.ts`) and `src/app/analytics.tsx`
- `TextInput`, `PrimaryButton`, `SecondaryButton`, `ScreenHeader` (`src/app/s/[code]/views/text-field.tsx`, `ui.tsx`)
- The participant cookie pattern (`src/lib/participant.ts`: httpOnly, `sameSite: "lax"`, `secure` in production, a narrow `path`)
- The Route Handler header pattern (`src/app/area-suggestions/route.ts`, `src/app/s/[code]/card/[card]/route.ts`)
- The source-scan test pattern (`src/app/places-privacy.test.ts`, `src/app/client-handlers.test.ts`)
- The DI flow + console-spy test pattern (`src/lib/flows/create-session.ts` and its test)
- `scripts/db-cleanup.mjs`, `scripts/cloud-supabase.sh`, `supabase/config.toml`, the pgTAP style in `supabase/tests/llm_calls.test.sql`

## Build preconditions
0. **T00 (design snapshot refresh) runs first, in parallel with T01**, then T00b syncs its tokens into `globals.css` straight away (T00 leaves `design-tokens.test.ts` red on the new tokens until then). T10 and T11 build the Google button and the danger button from that snapshot.
1. **T01 first.** It confirms on a local Supabase stack (GoTrue v2.197.0, the CLI's image) the facts below that can't be settled by reading. It records *plan corrections* that T02, T05 and T08 apply. Anything beyond a mechanical correction makes T01 `blocked`, and building stops for the user.
2. New dependency `@supabase/ssr` and server-only env var `SUPABASE_PUBLISHABLE_KEY`: user-approved (spec D2, D12). Nothing else new needs approval except the questions at the end.

## Verdicts on the spec's verify-items

### A9: blocking public email sign-up while keeping Google sign-up and owner-created users
**Verdict: workable with the `before_user_created` Auth Hook (Postgres function). There's no per-provider sign-up switch on hosted Supabase.**
- Config facts (this repo's CLI v3.1.0, GoTrue v2.197.0): `[auth] enable_signup = false` (GoTrue `GOTRUE_DISABLE_SIGNUP`) blocks every new user, Google included. `[auth.email] enabled = false` (`GOTRUE_EXTERNAL_EMAIL_ENABLED`) also blocks password sign-in. There's no email-only sign-up switch in GoTrue's env (checked against the CLI binary's GoTrue variables). The hosted dashboard mirrors those same switches ("Allow new users to sign up", per-provider "Enable"), so there's no hosted per-provider sign-up switch either.
- The CLI supports `[auth.hook.before_user_created]` (`enabled`, `uri`, `secrets`; found in the CLI binary). Hosted Supabase configures the same hook under Authentication → Hooks. Postgres-function hooks are expected to be available on the Free plan; the owner confirms this in the dashboard at deploy (Ops step 2). If they aren't, building of the deploy stops and the spec's conditional open question 1 goes to the user.
- **T01 result (2026-11-22): variant H1.** Admin create (the dashboard's Add user) doesn't call the hook; public sign-up, OTP/magic-link sign-up and Invite do and are refused (403, `error_code: "unknown"`). The question of Add user being caught is resolved: it isn't.
- **Hook rule (H1):** allow when `event.user.app_metadata.provider = 'google'` and `event.user.is_anonymous` is not true; reject everything else with `{"error":{"http_code":403,"message":"Sign-ups are closed."}}`. A Google sign-in that links to an existing user (R15) creates no user, so the hook doesn't run.
- **What T01 must settle:** whether a dashboard "Add user" (`POST /auth/v1/admin/users` with the secret key, `email_confirm: true`) reaches the hook, and what its payload holds next to a public `POST /auth/v1/signup`.
  - Admin creation doesn't reach the hook → **H1** as written.
  - (Not needed, kept for the record.) It reaches the hook, but the payload has a field only admin creation can produce → **H2a**: H1 plus "allow when <that field>". T01 names the field.
  - (Not needed, kept for the record.) It reaches the hook and nothing distinguishes it → **H2b**: H1 plus "allow when `app_metadata.created_by = 'owner'`" (only the admin API can set `app_metadata`). The owner then creates testers with a repo script instead of the dashboard (question 2). Password resets stay in the dashboard (an update creates no user).

### A10: recovery, magic-link and OTP endpoints without a custom mailer
**Verdict: as the spec assumes; acceptable.**
- GoTrue has no switch for `/recover`, `/otp` or `/magiclink` separate from the email provider, and turning the email provider off kills password sign-in.
- With no custom SMTP, hosted Supabase's built-in mailer delivers only to the project's team-member addresses and is rate-limited (`email_sent`, hosted default 2 per hour), so a tester (not a team member) never receives a Supabase email. Only the owner's own address could get one if someone called those endpoints directly. That's accepted (A10).
- `/otp` with `create_user: true` for an unknown email tries to create a user, and the hook rejects it (AT7). For an existing tester it only attempts a send, which the mailer refuses.
- Locally, `[local_smtp]` (Mailpit) catches every email. That's local only.
- Kept: `enable_confirmations = false`, no `[auth.email.smtp]` section. T02's config test pins both (AT24).

### R39 / A11: do Supabase's per-IP limits count our server's IP?
**Verdict: yes. Plan the spec's fallback limit.**
- GoTrue keys its rate limits on the client IP its gateway sees. Password sign-in (`/token?grant_type=password`), the PKCE code exchange (`/token?grant_type=pkce`) and refresh (`/token?grant_type=refresh_token`) are all called from our Vercel functions, so they count our server's egress IP. All users share one bucket.
- Only Google's authorize redirect (`/auth/v1/authorize`) and Supabase's own `/auth/v1/callback` are browser requests that carry each person's IP.
- We don't forward the person's IP to Supabase. Supabase may offer a trusted-server forwarding header, but it couldn't be verified here and would need the secret key in the sign-in client, which the spec forbids.
- **Fallback (A11), decided in P7:** at most 10 failed password sign-ins per email per 15 minutes. It's keyed by an HMAC of the normalised email, with no IP and no email stored.
- **Hosted values to record** (Supabase's documented defaults; the owner confirms them in Dashboard → Authentication → Rate Limits at deploy, and T13 records the observed values):
  - sign-ups and sign-ins 30 per 5 min per IP;
  - token refresh 150 per 5 min;
  - token verifications 30 per 5 min;
  - anonymous 30 per hour;
  - emails 2 per hour (built-in SMTP);
  - SMS 30 per hour.
- Local values are in `supabase/config.toml` (`sign_in_sign_ups = 30`, `token_refresh = 150`).
- **Accepted risk (beta):** since everyone shares our server's bucket, a flood of password attempts with random emails can block all sign-ins for up to 5 minutes. The per-email limit doesn't stop that.

### Triggers on `auth.users` to strip the photo, and the field names
**Verdict: supported. Strip `avatar_url` and `picture`.**
- GoTrue writes Google's claims into `auth.users.raw_user_meta_data` and `auth.identities.identity_data`. Google's claims put the photo under `picture`, which GoTrue also copies to `avatar_url`. The other keys are kept: `name`, `full_name`, `email`, `email_verified`, `iss`, `sub`, `provider_id`, `phone_verified`, and `custom_claims` (for example `hd`).
- GoTrue rewrites both columns on every Google sign-in with an `UPDATE`.
- **Design:** `BEFORE INSERT OR UPDATE` row triggers (no column list) on `auth.users` and `auth.identities` that remove the top-level keys `avatar_url` and `picture`.
- Triggers on `auth.users` are the documented Supabase pattern on hosted projects (functions live in `public`). The trigger on `auth.identities` uses the same privilege. T01 confirms that `postgres` may create both (and the flow-state trigger, P4) on the local image, which mirrors hosted grants. If `npx supabase db push` refuses one on hosted, the deploy stops (Ops) and that task goes back to the senior developer.
- The trigger functions only edit `NEW`. They're `security invoker`, and T01 proved they fire for GoTrue's own writes (`supabase_auth_admin`); pgTAP (run as `postgres`, which can't switch to that role) checks the writes as `postgres` plus `tgenabled = 'O'`.

### Does `@supabase/ssr` accept httpOnly cookies scoped to the account path?
**Verdict: yes.**
- The server client never reads cookies from page script. It gets them through our `getAll` and writes them through our `setAll(cookiesToSet)`. Each write carries `{ name, value, options }`, and the options are ours to override.
- `makeAccountClient` (T05) forces `path: "/account"`, `httpOnly: true`, `sameSite: "lax"` and `secure` (production). It keeps `maxAge` / `expires` (the library's ~400-day default, `0` on removal). `cookieOptions.name = "acct"` sets the storage key, so the cookies are `acct`, `acct.0`…`acct.n` (chunks) and `acct-code-verifier`.
- The library's default `httpOnly: false` exists only for browser clients. We have none.
- The PKCE verifier is written by `signInWithOAuth` at `POST /account/google` and read at `/account/google/callback`, both under `/account`.
- `@supabase/ssr` isn't installed yet and isn't in the npm cache, so T05 proves this offline: a real `signInWithOAuth` with a fake cookie jar must emit `acct-code-verifier` with our options. If the library doesn't flush the verifier through `setAll`, T05 is `blocked`.

### R15 / A8: Google sign-in reaching an existing password account with the same verified email
**Verdict: expected to work with no code. Manual check on production (AT18).**
- GoTrue links identities automatically: a new OAuth identity whose email the provider reports as verified (Google always does) joins the existing user with that email instead of creating a new one.
- Owner-created users are marked confirmed ("Auto Confirm User" = `email_confirm: true`), which is the condition GoTrue needs to link safely. `enable_manual_linking` stays `false`.
- After linking, Google's name lands in `raw_user_meta_data` (photo stripped by the trigger), so the account page shows it.
- If production shows a duplicate user instead, AT18 fails and the case goes back to the senior developer. A8 then requires a generic failure; that needs a hook rule comparing emails, which isn't designed here.

### Other facts (T01 confirms)
- **R24:** after `signOut({ scope: "global" })` or user deletion, `GET /auth/v1/user` with a still-unexpired access token fails, because GoTrue loads the token's `session_id` and finds no session. That's why `getUser()` (not `getSession()` or `getClaims()`) is called on every account request.
- **R8 (T01 F5, from GoTrue source):** GoTrue's Google provider requests only `email profile`, so we pass `scopes: "openid"` (P14). The live URL couldn't be observed in cloud; production check P5 confirms `openid email profile`.
- **R24 (T01 F4):** revoked and deleted sign-ins come back from `GET /user` as 403 `session_not_found` / `user_not_found`; `classifyAuthError` maps them to signed out (R43).
- **A8 (T01 F9):** linking keeps the tester's password only if the user is confirmed: Add user must have Auto Confirm User on (owner note in T13).
- **R39 (T01 F8):** local GoTrue applies no IP rate limits (`GOTRUE_RATE_LIMIT_HEADER` unset), so locally only our per-email limit is active; it stands.
- **A12:** `minimum_password_length = 12` also applies to admin-created users.
- **R14:** `auth.flow_state` holds `provider_access_token` / `provider_refresh_token` between Google's callback and our exchange (P4). T01 records the exact columns of `auth.flow_state`, `auth.identities` and `auth.users` on v2.197.0.

## Design summary
Supabase Auth runs only on our server.
- **Server client:** `@supabase/ssr` is wrapped in `makeAccountClient` (`src/lib/auth/supabase.ts`), with the publishable key read only by `src/lib/auth/env.ts`. Every cookie it writes is forced to `acct*`, `path=/account`, httpOnly, SameSite=Lax and Secure in production.
- **Proxy:** `src/proxy.ts` (Next 16's middleware) matches exactly `/account`. It refreshes the tokens there, so rotation never happens during a Server Component render. No other route runs it, and no session code imports `src/lib/auth`.
- **Google sign-in:** a `POST /account/google` Route Handler calls `signInWithOAuth` (PKCE, `skipBrowserRedirect`), which writes the verifier cookie, then 303s to Supabase's authorize URL. `GET /account/google/callback` exchanges the code, immediately refreshes (fresh JWT and user from the database, no Google tokens) and 303s to `/account` with no query. On any failure it sets the one-shot `acct_notice` cookie (`google_failed`, at most 30 s) that makes `/account` show the generic message; the proxy clears it on the page load that shows it. The callback acts only when this browser holds a PKCE verifier cookie, and the start redirects to the canonical host first (see *Review fixes*).
- **Password sign-in:** a Server Action on `/account` runs `handlePasswordSignIn`. It validates the input, reserves an attempt in `password_attempts` (an atomic Postgres function: at most 10 per HMAC'd email per 15 minutes), calls `signInWithPassword` and pads every failure to at least 1 s, returning one identical `{ failed: true }`.
- **Account page:** `/account` is a static shell with a Suspense child that calls `getUser()` (R24) and shows one of four views: preview/unavailable, signed out, couldn't check (Supabase Auth unreachable: "Couldn't load your account right now. Please try again." with a retry, cookies untouched), or signed in (email, name or "No name", created date, notes, Sign out, Sign out on all devices, Delete).
- **Deletion:** a Server Action re-checks the user, then calls `auth.admin.deleteUser` with the existing secret-key client, which removes the user, identities and sessions in one statement (future tables reference `auth.users(id) on delete cascade`). It then clears the cookies and returns the confirmation state.
- **Database:** a migration adds the `before_user_created` hook function (public sign-up closed), photo-stripping triggers on `auth.users` / `auth.identities`, a trigger that drops Google's tokens from `auth.flow_state`, and the attempts table. pgTAP covers all of it.
- **Landing page:** gains a static "Account" link. Analytics URLs lose their query strings, so a misrouted `?code=` can never reach Vercel.

## Data model

### Migration 1 (T02): `accounts_auth_lockdown`
```sql
-- Before User Created hook (A9). Variant H1 (T01): exactly this rule, no other allow branch.
create function public.hook_before_user_created(event jsonb) returns jsonb
  language sql stable security invoker set search_path = ''
  as $$ select case
    when coalesce((event->'user'->>'is_anonymous')::boolean, false) then <reject>
    when event->'user'->'app_metadata'->>'provider' = 'google' then '{}'::jsonb
    else <reject> end $$;
-- <reject> = '{"error":{"http_code":403,"message":"Sign-ups are closed."}}'::jsonb
revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;

-- R13: strip the photo on every write.
create function public.strip_user_photo() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.raw_user_meta_data is not null then
    new.raw_user_meta_data := new.raw_user_meta_data - 'avatar_url' - 'picture';
  end if;
  return new;
end $$;
create trigger strip_user_photo before insert or update on auth.users
  for each row execute function public.strip_user_photo();

create function public.strip_identity_photo() returns trigger … same on new.identity_data …;
create trigger strip_identity_photo before insert or update on auth.identities
  for each row execute function public.strip_identity_photo();

-- R14: Google's tokens never rest in auth.flow_state (P4).
create function public.drop_flow_provider_tokens() returns trigger … 
  new.provider_access_token := null; new.provider_refresh_token := null; return new; …;
create trigger drop_flow_provider_tokens before insert or update on auth.flow_state
  for each row execute function public.drop_flow_provider_tokens();

revoke execute on function public.strip_user_photo(), public.strip_identity_photo(),
  public.drop_flow_provider_tokens() from public, anon, authenticated;
```
Column names are subject to T01 corrections. A `null` `raw_user_meta_data` stays null. A null `event.user.app_metadata` falls through to reject.

### Migration 2 (T03): `accounts_password_attempts`
```sql
create table public.password_attempts (
  id bigint generated always as identity primary key,
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),  -- HMAC-SHA256 hex of the normalised email (P7)
  attempted_at timestamptz not null default now()
);
create index password_attempts_key_time_idx on public.password_attempts (key_hash, attempted_at);
create index password_attempts_time_idx on public.password_attempts (attempted_at);
alter table public.password_attempts enable row level security;
revoke all on public.password_attempts from anon, authenticated;

-- Atomic reserve: purge everything ≥ 15 min old, then refuse if this key has ≥ 10 rows, else insert one.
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
-- A successful sign-in doesn't count: its reserved row is removed.
create function public.forget_password_attempt(p_id bigint) returns void
  language sql volatile security invoker set search_path = ''
  as $$ delete from public.password_attempts where id = p_id $$;
-- Daily cleanup (scripts/db-cleanup.mjs). Returns rows deleted.
create function public.purge_old_password_attempts() returns integer
  language sql volatile security invoker set search_path = ''
  as $$ with d as (delete from public.password_attempts
        where attempted_at <= pg_catalog.now() - interval '15 minutes' returning 1)
        select count(*)::integer from d $$;
-- all three: revoke from public, anon, authenticated; grant execute to service_role.
```
The window semantics: the 11th attempt inside 15 minutes of the first failure is refused, even with the right password (AT44). Once the oldest row is 15 minutes old it's purged and the next attempt goes through.

### Rules for later features (R33, recorded in CLAUDE.md by T13)
Any table that ties data to an account has `user_id uuid not null references auth.users(id) on delete cascade` and no email/name/profile column (R38), so `auth.admin.deleteUser` removes everything in one statement. A table that can't cascade must make deletion fail (FK `restrict`), which leaves the account intact (R33).

No session-side table changes. `sessions`, `participants`, `picks`, `swipes` and `pool_cards` never reference `auth.users` (R3; pgTAP AT43).

## Access control
| Resource | anonymous visitor | signed-in holder (own) | another holder | owner / admin | enforced by |
|----------|-------------------|------------------------|----------------|---------------|-------------|
| `/account` page | signed-out view (or preview view) | own email, name, created date | n/a: only the caller's own user is ever loaded (`getUser()` from the caller's cookie) | Supabase dashboard | `loadAccountView` → `getUser()` on every request (R24) |
| `POST /account/google` | starts a Google sign-in | same (re-sign-in) | n/a | n/a | Route Handler; refuses when `signInAvailable` is false |
| `GET /account/google/callback` | completes with the verifier cookie from their own browser | same | another browser's code fails (no verifier) | n/a | PKCE in GoTrue; `isPlausibleAuthCode` |
| Server Action `signInWithPassword` | tries owner-created accounts | n/a | n/a | n/a | `handlePasswordSignIn` (attempt limit, generic failure) |
| Server Actions `signOut`, `signOutEverywhere` | no effect (no session) | ends own sessions | n/a | n/a | `signOut` uses the caller's own token |
| Server Action `deleteAccount` | redirect to `/account` | deletes own user only (`id` from `getUser()`, never from input) | impossible: no id input | dashboard | `handleDeleteAccount` |
| `public.password_attempts` + 3 functions | denied | denied | denied | server (`service_role`) | RLS on, no policies, revoked grants |
| `public.hook_before_user_created` | denied | denied | denied | `supabase_auth_admin` only | grants |
| Supabase Auth API called directly with the publishable key | sign-up / OTP / anonymous / other providers refused (hook + config); Google sign-up allowed; password sign-in to existing accounts allowed (Supabase's own limits) | normal | n/a | admin API with secret key | GoTrue config + hook (AT7) |
| PostgREST with the publishable key | every `public` table and function denied | same (an `authenticated` JWT still has no grants) | same | n/a | RLS + revoked grants (AT41) |

No action takes a user id, email or session id from the client. Deletion and sign-out act only on the user resolved from the caller's own cookies.

## Fixed values (`src/lib/core/account.ts`, T04)
| Constant | Value | Spec |
|----------|-------|------|
| `ACCOUNT_PATH` | `"/account"` | A2 |
| `GOOGLE_START_PATH` | `"/account/google"` | R9 |
| `GOOGLE_CALLBACK_PATH` | `"/account/google/callback"` | R9 |
| `ACCOUNT_COOKIE` | `"acct"` (storage key: cookies `acct`, `acct.N`, `acct-code-verifier`) | R23, A2 |
| `NOTICE_COOKIE` / `NOTICE_VALUE` / `NOTICE_DELETED` / `NOTICE_DELETED_GOOGLE` / `NOTICE_MAX_AGE_S` | `"acct_notice"` / `"google_failed"` / `"deleted"` / `"deleted_google"` / `30` (a ceiling; normally cleared on the next page load) | R11, R12, R32 |
| `PROXY_CHECK_HEADER` / `ProxyCheck` | `"x-acct-check"` / `"ok" \| "unreachable"` (set by the proxy on the forwarded request, overwriting any client value) | R24, R43 |
| `PASSWORD_ATTEMPT_LIMIT` / `PASSWORD_ATTEMPT_WINDOW_MIN` | `10` / `15` (also in SQL; pgTAP pins them) | A11 |
| `PASSWORD_FAIL_MIN_MS` | `1000` | R18, P8 |
| `EMAIL_MAX` / `PASSWORD_MAX` | `254` / `1024` | R18 |

New `LogEvent` names (fixed, R36): `account_google_failed`, `account_password_failed`, `account_password_limited`, `account_attempts_failed`, `account_sign_out_failed`, `account_delete_failed`, `account_check_failed`.

## Core rules (pure, `src/lib/core/account.ts`, T04)
```ts
export type AccountCookieOptions = { path: "/account"; httpOnly: true; sameSite: "lax"; secure: boolean; maxAge?: number; expires?: Date };
export function accountCookieOptions(base: { maxAge?: number; expires?: Date } | undefined, secure: boolean): AccountCookieOptions;
export function isAccountCookie(name: string): boolean;
export function signInAvailable(env: { vercelEnv?: string; url?: string; key?: string }): boolean;
export function parsePasswordSignIn(input: { email: unknown; password: unknown }): { email: string; password: string } | null;
export function attemptKey(normalisedEmail: string, secret: Uint8Array): string;
export function failurePadMs(startedAt: number, now: number): number;
export function isPlausibleAuthCode(code: unknown): code is string;
export function isAuthorizeUrl(url: string, supabaseUrl: string): boolean;
export function providersOf(appMetadata: unknown): string[];
export function displayName(userMetadata: unknown): string | null;
export function formatCreated(iso: unknown): string | null;
export type AccountSummary = { email: string; name: string | null; created: string; google: boolean; password: boolean };
export function summariseAccount(u: { email?: unknown; created_at?: unknown; user_metadata?: unknown; app_metadata?: unknown }): AccountSummary | null;
export type PasswordFormState = { failed: boolean };
export type AccountActionState = { kind: "idle" } | { kind: "failed" } | { kind: "deleted"; google: boolean };
export type UserCheck = { kind: "user"; user: AccountUser } | { kind: "none" } | { kind: "unreachable" };
export function classifyAuthError(e: unknown): "none" | "unreachable";
export const AUTH_TIMEOUT_MS = 5000;
```
Rules:
- `accountCookieOptions(base, secure)` returns exactly `{ path: "/account", httpOnly: true, sameSite: "lax", secure }`, plus `maxAge` if `base?.maxAge` is a number and `expires` if `base?.expires` is a Date. Every other key (`domain`, `partitioned`, `priority`, `sameSite: "none"`, `httpOnly: false`, `path: "/"`) is dropped.
- `isAccountCookie(name)` (as built): `/^acct(?:-code-verifier|-flows-code-verifier|-flow-[A-Za-z0-9_-]{8,64}-code-verifier)?(?:\.\d{1,3})?$/`. `acct_notice` doesn't match; it's handled separately. `isVerifierCookie(name)` = an account cookie ending in `-code-verifier` (any chunk).
- `signInAvailable`: `false` if `vercelEnv === "preview"`, `false` if `url` or `key` is missing or empty, else `true` (R40, P10).
- `parsePasswordSignIn` (as built: `PasswordSignInSchema.safeParse`, a Zod object with the same rules, exported from `account.ts`):
  - `email` must be a string. Trim and lowercase it; it must be 3–254 chars and match `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`.
  - `password` must be a string of 1–1024 chars, not trimmed.
  - Anything else → `null`.
- `attemptKey(email, secret)` = `createHmac("sha256", secret).update(email, "utf8").digest("hex")` (64 hex chars).
- `failurePadMs(s, n)` = `Math.max(0, 1000 - (n - s))`.
- `isPlausibleAuthCode(c)`: a string matching `/^[A-Za-z0-9._~-]{8,256}$/`.
- `isAuthorizeUrl(url, base)`: both parse as URLs; same `origin`; `pathname === "/auth/v1/authorize"`; `searchParams.get("provider") === "google"`; `code_challenge` present; `searchParams.get("code_challenge_method")?.toLowerCase() === "s256"`. Otherwise `false`, never a throw.
- `providersOf(m)`: `m.providers` filtered to strings if it's an array; else `[m.provider]` if that's a string; else `[]`.
- `displayName(m)`: the first of `m.full_name`, `m.name` that is a string whose trimmed length is 1–200, trimmed; else `null`.
- `formatCreated(iso)`: a string that parses to a valid Date → `new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d)` (e.g. `"22 November 2026"`); else `null` (P11).
- `classifyAuthError(e)` (couldn't-check state, user decision 2026-11-22): `"none"` when `e` is an object whose `name` is `"AuthSessionMissingError"`, or whose numeric `status` is 400–499 (invalid, expired or revoked sign-in; T01 F4: revoked or deleted sign-ins are **403** `session_not_found` / `user_not_found`; also `bad_jwt`, `refresh_token_not_found`, …). Everything else is `"unreachable"`: `AuthRetryableFetchError` (network, abort/timeout, 502–504), any `status` ≥ 500, a missing or non-numeric `status`, a non-object, or a thrown exception. Status `429` (rate limited) is `"unreachable"`: the sign-in isn't invalid.
- `summariseAccount(u)`: `null` unless `u.email` is a non-empty string and `formatCreated(u.created_at)` isn't null. Else `{ email, name: displayName(u.user_metadata), created, google: providers.includes("google"), password: providers.includes("email") }`.

## Server logic

### Env and client (T05)
- `src/lib/auth/env.ts` (no `server-only`, so the proxy can import it). It's the **only** `src/` reader of `SUPABASE_PUBLISHABLE_KEY` and `VERCEL_ENV`.
  ```ts
  export function accountEnv(): { available: boolean; url: string | undefined; key: string | undefined; siteUrl: string | undefined; secure: boolean };
  ```
  - `url` = `NEXT_PUBLIC_SUPABASE_URL` (server code only, A6); `key` = `SUPABASE_PUBLISHABLE_KEY`; `siteUrl` = `NEXT_PUBLIC_SITE_URL`.
  - `secure` = `NODE_ENV === "production"`; `available` = `signInAvailable({ vercelEnv: VERCEL_ENV, url, key })`.
- `src/lib/auth/supabase.ts` (no `server-only`). It's the **only** importer of `@supabase/ssr`.
  ```ts
  export type CookieJar = { getAll(): { name: string; value: string }[]; setAll(list: { name: string; value: string; options: AccountCookieOptions }[]): void };
  export function makeAccountClient(jar: CookieJar): SupabaseClient | null; // null when !accountEnv().available
  ```
  - Also exports `accountCookiesOf(list)` = `list.filter((c) => isAccountCookie(c.name))`.
  - `createServerClient(url, key, { cookies: { getAll: () => accountCookiesOf(jar.getAll()), setAll: (list) => jar.setAll(list.map((c) => ({ name: c.name, value: c.value, options: accountCookieOptions(c.options, secure) }))) }, cookieOptions: { name: ACCOUNT_COOKIE, path: ACCOUNT_PATH, httpOnly: true, sameSite: "lax", secure }, auth: { flowType: "pkce", autoRefreshToken: false, persistSession: true, detectSessionInUrl: false } })`.
  - `global.fetch`: `(input, init) => fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(AUTH_TIMEOUT_MS)]) : AbortSignal.timeout(AUTH_TIMEOUT_MS) })`, so a hung Supabase becomes a retryable error (`unreachable`) after 5 s instead of a stuck page.
  - If the installed `@supabase/ssr` passes a second `headers` argument to `setAll`, ignore it (our headers already say no-store).

### Server adapters (T08), `src/lib/auth/server.ts` (`server-only`)
- `accountClient()`: `const store = await cookies()`; `makeAccountClient({ getAll: () => store.getAll(), setAll: (list) => { try { for (const c of list) store.set(c.name, c.value, c.options) } catch { /* Server Component render: the proxy has already refreshed */ } } })`.
- `authPort(): Promise<AuthPort | null>` (`null` when unavailable). Adapters never throw (each is wrapped in try/catch → the failure value), never return or log `error` objects, and never touch `provider_token`:
  - `getUser` → `(await c.auth.getUser())`: `data.user` without `error` → `{ kind: "user", user: { id, email, created_at, user_metadata, app_metadata } }`; an `error` → `{ kind: classifyAuthError(error) }`; a throw → `{ kind: "unreachable" }`. The adapter never touches cookies for `unreachable` (auth-js keeps the session on retryable errors; it removes it only for invalid ones).
  - `startGoogle(redirectTo)` → `c.auth.signInWithOAuth({ provider: "google", options: { redirectTo, skipBrowserRedirect: true } })` with `scopes: "openid"` (P14). Returns `data.url` or `null`.
  - `exchangeCode(code)` → `!(await c.auth.exchangeCodeForSession(code)).error`.
  - `refresh()` → `!(await c.auth.refreshSession()).error`.
  - `signOut(scope)` → `!(await c.auth.signOut({ scope })).error`.
  - `signInWithPassword(email, password)` → `!(await c.auth.signInWithPassword({ email, password })).error`.
- `clearAccountCookies()`: for every `store.getAll()` cookie where `isAccountCookie(name)`: `store.set(name, "", accountCookieOptions({ maxAge: 0 }, secure))`.
- `readNotice(): Promise<AccountNotice>` = `parseNotice(store.get(NOTICE_COOKIE)?.value)` (`"google_failed" | "deleted" | "deleted_google" | null`). `setNotice(value = NOTICE_VALUE)`: `store.set(NOTICE_COOKIE, value, accountCookieOptions({ maxAge: 30 }, secure))`. `setDeletedNotice(google)` sets `deleted` / `deleted_google` and never throws. `clearNotice()` expires it if present (called by the success paths: password sign-in, both sign-outs, a successful callback).
- `loadAccountView(): Promise<AccountView>` = `loadAccount({ available, auth: port, proxyCheck: (await headers()).get(PROXY_CHECK_HEADER), notice: await readNotice(), log: logEvent })` (T07's flow).
- `googleRedirectTo()` = `` `${siteUrl}${GOOGLE_CALLBACK_PATH}` `` (siteUrl without a trailing slash).

### Data layer (T08), `src/lib/db/accounts.ts` (`server-only`)
- `deleteAuthUser(id: string): Promise<boolean>` → `!(await db().auth.admin.deleteUser(id)).error` (hard delete; try/catch → `false`).
- `beginPasswordAttempt(key: string): Promise<number | null>` → `db().rpc("begin_password_attempt", { p_key: key })`. An error → `throw new Error("password_attempts")` (fixed text, no details). Otherwise `data` as a number, or `null`.
- `forgetPasswordAttempt(id: number): Promise<void>` → rpc `forget_password_attempt`; an error → `throw new Error("password_attempts")`.
- `passwordAttemptSecret(): Uint8Array` → `derivedSecret("accounts password-attempt key v1")`, a new export of `src/lib/db/client.ts`: `createHash("sha256").update(label + "\0" + SUPABASE_SECRET_KEY).digest()`. It throws the existing message if the key is unset. `client.ts` stays the only `src/` reader of `SUPABASE_SECRET_KEY` (P7).

### Proxy (T08), `src/proxy.ts`
- `export const config = { matcher: ["/account"] }`. It exactly matches the page and the Server Action POSTs to it. Not `/account/:path*`: the start and callback handlers manage their own cookies.
- `export async function proxy(request: NextRequest)`: `if (!accountEnv().available) return NextResponse.next()`. Otherwise `let response = NextResponse.next({ request })` and build the client with `makeAccountClient`:
  - `getAll`: `request.cookies.getAll()`.
  - `setAll`: set each cookie on `request.cookies` (name/value), then `response = NextResponse.next({ request })` and `response.cookies.set(name, value, options)` for each.

  Then `await client.auth.getUser()` and return `response`. Everything is wrapped in try/catch → `NextResponse.next()`. No logging.
- **As built (review fix ef2352e, 783b40b):** the proxy collects the cookies `setAll` writes, classifies `getUser()`'s error with `classifyAuthError`, and sets the forwarded request header `x-acct-check` to `ok` or `unreachable` (always overwriting any client-sent value). Then it builds one `NextResponse.next({ request })` carrying the written cookies. The page calls `getUser()` only when the header is `ok`, so tokens never refresh during render; otherwise it shows the couldn't-check view. On a `GET` page load that isn't a prefetch (`shouldClearNotice`), the response also expires `acct_notice`; the page still reads it from this request.
- No other proxy or middleware file exists (A2).

### Flows (DI, no `server-only`, no db imports)

#### `handlePasswordSignIn` (T06), `src/lib/flows/password-sign-in.ts`
```ts
export type PasswordSignInDeps = {
  available: boolean;
  signIn(email: string, password: string): Promise<boolean>;
  beginAttempt(key: string): Promise<number | null>; // throws on storage error
  forgetAttempt(id: number): Promise<void>;
  keyFor(normalisedEmail: string): string;
  now(): number;
  sleep(ms: number): Promise<void>;
  log(e: LogEvent): void;
};
export async function handlePasswordSignIn(deps: PasswordSignInDeps, input: { email: unknown; password: unknown }): Promise<{ ok: boolean }>;
```
1. `started = now()`. `fail()` = `await sleep(failurePadMs(started, now())); return { ok: false }`.
2. `!available` → `fail()`, with no other dependency called and nothing logged.
3. `p = parsePasswordSignIn(input)`; `null` → `fail()` (no Supabase call, no attempt recorded, nothing logged).
4. `id = await beginAttempt(keyFor(p.email))`. A throw → log `account_attempts_failed`, `fail()` (fail closed). `null` → log `account_password_limited`, `fail()`, with no Supabase call.
5. `r = await signIn(p.email, p.password)`: a `PasswordCheck` (`"ok" | "invalid" | "unreachable"`; a throw → `unreachable`). The adapter maps a Supabase error with `classifyAuthError` (`none` → `invalid`, else `unreachable`).
6. `ok` or `unreachable`: `await forgetAttempt(id)` (a throw → log `account_attempts_failed`), so an outage never counts toward the lock.
7. `ok` → `{ ok: true }` with no padding. `invalid` → log `account_password_failed`, `fail()`. `unreachable` → log `account_password_unreachable`, `fail()` (the same reply).

Every failure returns a fresh `{ ok: false }` with nothing else in it (R18, AT22).

#### Account flows (T07), `src/lib/flows/account.ts`
```ts
export type AccountUser = { id: string; email: string | null; created_at: string; user_metadata: unknown; app_metadata: unknown };
export type AuthPort = {
  getUser(): Promise<UserCheck>; // UserCheck from @/lib/core/account
  startGoogle(redirectTo: string): Promise<string | null>;
  exchangeCode(code: string): Promise<boolean>;
  refresh(): Promise<boolean>;
  signOut(scope: "local" | "global"): Promise<boolean>;
  signInWithPassword(email: string, password: string): Promise<PasswordCheck>;
};
export type AccountView = { kind: "unavailable" } | { kind: "unreachable" } | { kind: "signed_out"; googleFailed: boolean } | { kind: "signed_in"; account: AccountSummary };
export async function loadAccount(deps: { available: boolean; auth: Pick<AuthPort, "getUser"> | null; notice: boolean; log(e: LogEvent): void }): Promise<AccountView>;
export async function handleGoogleStart(deps: { available: boolean; auth: Pick<AuthPort, "startGoogle"> | null; redirectTo: string; supabaseUrl: string; log(e: LogEvent): void }): Promise<{ kind: "redirect"; to: string } | { kind: "unavailable" } | { kind: "failed" }>;
export async function handleGoogleCallback(deps: { available: boolean; auth: Pick<AuthPort, "exchangeCode" | "refresh" | "signOut"> | null; clearCookies(): Promise<void>; log(e: LogEvent): void }, code: unknown): Promise<{ kind: "signed_in" } | { kind: "failed" } | { kind: "unavailable" }>;
export async function handleSignOut(deps: { auth: Pick<AuthPort, "signOut"> | null; log(e: LogEvent): void }, scope: "local" | "global"): Promise<{ ok: boolean }>;
export async function handleDeleteAccount(deps: { auth: Pick<AuthPort, "getUser"> | null; deleteUser(id: string): Promise<boolean>; clearCookies(): Promise<void>; log(e: LogEvent): void }): Promise<{ kind: "signed_out" } | { kind: "deleted"; google: boolean } | { kind: "failed" }>;
```
- `loadAccount`:
  - `!available` or `auth === null` → `unavailable`.
  - `r = await getUser()` (a throw → `unreachable`).
  - `unreachable` → log `account_check_failed`, view `unreachable` (no cookie change).
  - `user` with `summariseAccount(r.user)` non-null → `signed_in`; otherwise (`none`, or a user without email/date) → `signed_out` with `googleFailed = notice`.
- `handleGoogleStart`:
  - `!available` or no auth → `unavailable` (no call).
  - `url = await startGoogle(redirectTo)` (a throw → null). If `url` is null or `!isAuthorizeUrl(url, supabaseUrl)` → log `account_google_failed`, `failed`.
  - Else `redirect` to `url`.
- `handleGoogleCallback`:
  - `!available` or no auth → `unavailable` (no call).
  - No PKCE verifier cookie in the request (`hasVerifier: false`, via `isVerifierCookie`) → log `account_google_failed`, `failed`, **with no sign-out and no cookie clearing**: this browser didn't start the flow (for example a cross-site link), so an existing sign-in is left alone.
  - If `isPlausibleAuthCode(code)` and `await exchangeCode(code)` and `await refresh()` (each throw → false, short-circuiting) → `signed_in`.
  - Otherwise: `await signOut("local")` (result and throw ignored), `await clearCookies()` (throw ignored), log `account_google_failed`, `failed`.
  - It takes only the code. The `error` and `error_description` params are never read (R11).
- `handleSignOut`:
  - No auth → `{ ok: true }` (nothing to end).
  - `ok = await signOut(scope)` (a throw → false). `!ok` → log `account_sign_out_failed`. Return `{ ok }`.
  - `@supabase/ssr` clears the cookies itself on success, and also when GoTrue reports the session already gone (401/403/404). On a network error it keeps them (we show "Couldn't sign out. Please try again." and stay signed in; user decision 2026-11-22, amended spec).
- `handleDeleteAccount`:
  - `r = await getUser()` (a throw → `unreachable`). `none` → `signed_out`, with no delete. `unreachable` → log `account_check_failed`, `failed` (the deletion-failure message; nothing removed, cookies untouched).
  - `google = providersOf(u.app_metadata).includes("google")`.
  - `ok = await deleteUser(u.id)` (a throw → false). `!ok` → log `account_delete_failed`, `failed`, with no cookie change (R33).
  - `ok` → `await clearCookies()` (throw ignored), `deleted` with `google`.

### Route Handlers and Server Actions (T09)
- **`POST /account/google`** (`src/app/account/google/route.ts`): `handleGoogleStart({ available, auth: await authPort(), redirectTo: googleRedirectTo(), supabaseUrl: url, log: logEvent })`.
  - `redirect` → `NextResponse.redirect(to, 303)`.
  - `unavailable` → 303 to `new URL(ACCOUNT_PATH, request.url)`.
  - `failed` → `await setNotice()`, then the same 303.
  - Headers on every response: `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`.
  - GET isn't exported (Next answers 405).
- **`GET /account/google/callback`** (`src/app/account/google/callback/route.ts`): `code = request.nextUrl.searchParams.get("code")`; `r = await handleGoogleCallback({ …, clearCookies: clearAccountCookies }, code)`. If `r.kind === "failed"` → `await setNotice()`. Always 303 to `new URL(ACCOUNT_PATH, request.url)` (no query, R11), with the same headers. A throw anywhere → the same 303 with `setNotice()`.
- **`src/app/account/actions.ts`** (`"use server"`, async exports only):
  - `signInWithPassword(_prev: PasswordFormState, formData: FormData): Promise<PasswordFormState>` → `handlePasswordSignIn` with deps:
    - `available` and `signIn` from `authPort()`;
    - `beginAttempt` / `forgetAttempt` from `src/lib/db/accounts.ts`, and `keyFor: (e) => attemptKey(e, passwordAttemptSecret())`;
    - `now: Date.now`, `sleep: (ms) => new Promise((r) => setTimeout(r, ms))`, `log: logEvent`;
    - input `{ email: formData.get("email"), password: formData.get("password") }`.

    `ok` → `redirect(ACCOUNT_PATH)` (outside try). Else return `{ failed: true }`.
  - `signOut(_prev: AccountActionState, _fd: FormData)` → `handleSignOut(…, "local")`; `ok` → `redirect(ACCOUNT_PATH)`; else `{ kind: "failed" }`.
  - `signOutEverywhere` is the same with `"global"`.
  - `deleteAccount(_prev, _fd)` → `handleDeleteAccount({ auth, deleteUser: deleteAuthUser, clearCookies: clearAccountCookies, log: logEvent })`:
    - `signed_out` → `redirect(ACCOUNT_PATH)`;
    - `deleted` → `{ kind: "deleted", google }`;
    - `failed` → `{ kind: "failed" }`.
  - None of them logs, throws with or returns the email, password, user id or Supabase errors.
- **`next.config.ts`** adds `source: "/account"` and `source: "/account/:path*"`, each with `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate` and `Referrer-Policy: same-origin` (R27; same reason as `/s/:code` for `same-origin`).

## UI (T10, T11, T12)
All in `src/app/account/`. Mobile-first, a `max-w-sm` column as on `/s/[code]`, tokens only, existing components.
- **`page.tsx`**: a static shell, `<main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center"><div className="flex w-full max-w-sm flex-col items-center gap-6"><Suspense fallback={<p className="text-body text-ink-muted">Loading…</p>}><AccountScreen /></Suspense></div></main>`. `AccountScreen` (async, in the same file) awaits `loadAccountView()` and switches:
  - `unavailable` → `<UnavailableView />`;
  - `unreachable` → `<UnreachableView />`;
  - `signed_out` → `<SignedOutView googleFailed={…} />`;
  - `signed_in` → `<SignedInView account={…} />`.

  `export const metadata = { title: "Your account · Swipe it out" }`.
- **`views/unavailable.tsx`** (T10): `ScreenHeader title="Your account"`, `<p className="text-body text-ink-muted">Sign-in isn't available on preview builds.</p>`, and the link "Back to start" (`href="/"`). No form, no button (R40).
- **`views/unreachable.tsx`** (T10): `ScreenHeader title="Your account"`, `<p role="alert" className="text-body text-ink">Couldn't load your account right now. Please try again.</p>`, `<PrimaryLink href="/account" prefetch={false}>Try again</PrimaryLink>` (re-runs the page, so `getUser()` is retried), and "Back to start". No sign-in options (they'd mislead someone still signed in). Reads and writes no cookie.
- **`views/signed-out.tsx`** (T10, Server Component):
  - `ScreenHeader title="Your account" subtitle="Optional. Save things for next time. We keep your email and name, nothing else, and never link them to your sessions."`;
  - if `googleFailed`, `<p role="alert" className="text-body text-danger">Sign-in didn't work. Please try again.</p>`;
  - `<GoogleButton />`; a divider "or"; `<PasswordForm />`; the hint "Forgot your password? Ask the person who set up your account."; and "Back to start".
- **`views/google-button.tsx`** (T10, Server Component): `GoogleSignInButton`, built from the refreshed snapshot's `components/GoogleSignInButton.md` (T00) and the tokens T00b added. It's `<form action="/account/google" method="post"><button type="submit" …>` with the official G logo copied unmodified from the snapshot's `assets/google/` into `public/google/`, and the fixed text "Continue with Google". It has light and dark variants through the tokens and is never loaded from Google (P15).
- **`views/password-form.tsx`** (T10, `"use client"`): `useActionState(signInWithPassword, { failed: false })`; `<form action={formAction}>` (POST to `/account`, never a GET).
  - Fields:
    - `TextInput id="email" name="email" label="Email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={254}`, controlled by local `useState` (never sent back by the server);
    - `PasswordInput id="password" name="password" label="Password" autoComplete="current-password" maxLength={1024}`, uncontrolled, with `key={resetKey}` where `resetKey` increments in an effect whenever `state` changes, so the field is empty after every failure.

    No `required` (the server answers empty input with the generic message).
  - `PrimaryButton type="submit" disabled={pending}`: "Sign in" / "Signing in…".
  - On failure, `<p role="alert" className="text-body text-danger">That email and password didn't work.</p>`.
- **`views/signed-in.tsx`** (T10 creates the rows, T11 adds the actions):
  - `ScreenHeader title="Your account"`, then a `<dl>` with three rows: "Email" → `account.email`; "Name" → `account.name ?? "No name"`; "Account created" → `account.created`. No avatar or `<img>`.
  - Notes: if `account.google`, "Your email and name come from Google. Change them there, and we'll update them next time you sign in with Google."; if `account.password`, "Your password was set by the person who set up your account. Ask them if you need it reset." (both if linked).
  - Then `<AccountActions google={account.google} />` and `<ReloadOnRestore />` (T11).
- **`views/account-actions.tsx`** (T11, `"use client"`). Three `useActionState` hooks (`signOut`, `signOutEverywhere`, `deleteAccount`) and a local `confirming` boolean.
  - **Default:** `SecondaryButton type="submit"` "Sign out" in its own form; `SecondaryButton type="submit"` "Sign out on all devices" in its own form; `DangerButton type="button"` "Delete account" → `confirming = true`.
  - **Sign-out failure** (either state `failed`): `<p role="alert" className="text-body text-danger">Couldn't sign out. Please try again.</p>` (R42, AT29a: the action returns `failed` without redirecting and no cookie is cleared, so the page keeps the signed-in view).
  - **Confirming:** `ScreenHeader level={2} title="Delete your account?" subtitle="This permanently deletes your account and everything saved in it, and signs you out on every device. It can't be undone. Sessions you're in aren't affected."`, a form with `DangerButton type="submit"` "Delete account" / pending "Deleting…", and `SecondaryButton` "Keep my account" → `confirming = false` (nothing posted).
  - **Delete failed:** "We couldn't delete your account. Nothing was removed. Please try again." (`role="alert"`, `text-danger`), still on the confirming panel.
  - **Deleted:** `signed-in.tsx` passes its header, rows and notes to `AccountActions` as `children`, which are rendered only in the default state. After deletion the screen shows only the confirmation: "Your account is deleted. We no longer have your email or name.", plus for Google "The app may still be listed under third-party connections in your Google Account; you can remove it there.", and a `PrimaryLink href="/"` "Back to start".
- **`views/reload-on-restore.tsx`** (T11, `"use client"`): `useEffect` adds a `pageshow` listener that calls `location.reload()` when `event.persisted` (back/forward cache, AT33), and removes it on cleanup.
- **`src/app/s/[code]/views/ui.tsx`** gains `DangerButton` (T11), built from the `danger` variant T00 adds to the snapshot's `Button.md` (P15).
- **`src/app/s/[code]/views/text-field.tsx`** gains `PasswordInput` (T10): the same markup and classes as `TextInput`, with `type="password"`.
- **Landing page** (T12): `src/app/page.tsx` adds, under the `SetupLauncher`, `<Link href="/account" prefetch={false} className="inline-flex min-h-12 items-center text-body-sm text-ink-muted underline underline-offset-4">Account</Link>`. It reads no cookie and imports nothing from `src/lib/auth` (R1, A1). `prefetch={false}` means a landing visit never triggers an `/account` request (P16).
- States: loading (Suspense fallback), unavailable, couldn't check, signed out (plain, Google failure, password failure, signing in), signed in (default, sign-out failure, confirming, deleting, delete failed, deleted).

## Integrations
- **Supabase Auth (GoTrue)**, from our server only:
  - Endpoints: `/token` (password, pkce, refresh), `/user`, `/logout`, and the admin `DELETE /admin/users/{id}` with the secret key.
  - **Sent:** the typed email and password (password sign-in only), the auth code and PKCE verifier, and our tokens. Nothing from sessions, and no IP or user agent added by us.
  - **Failure:** generic messages; nothing logged but the fixed names.
- **Browser redirects** (R9): our origin → Supabase `/auth/v1/authorize` → Google consent → Supabase `/auth/v1/callback` → our `/account/google/callback` → `/account`. The browser loads no Supabase script and holds no key.
- **Google**: scopes `openid email profile` (P14), no `access_type=offline`, no `prompt`. We never request or read provider tokens (R14).
- No OpenAI, Google Places or analytics involvement (R37).

## Privacy enforcement
1. **No personal data / R38:**
   - Our tables hold no email or name: `password_attempts` holds only an HMAC; pgTAP AT43 scans `public` columns.
   - The photo is stripped by triggers on both auth tables (R13), and Google's tokens are nulled in `auth.flow_state` (R14).
   - The callback refreshes, so the stored cookie holds a session from the database (no `provider_token`, no photo claim).
   - The page renders only email, name and created date.
2. and 3. Untouched. No session code imports `src/lib/auth`; scans in T05 and T12 enforce it (R3).
4. Untouched (AT3).
5. **Retention:**
   - Accounts are never purged (the cleanup script never touches `auth`; source test, AT40).
   - Deletion is one admin call and cascades.
   - Attempt rows are purged on every attempt and daily (R39, A11: up to about a day).
6. **Server-only:**
   - `@supabase/ssr` is imported only by `src/lib/auth/supabase.ts`, and the publishable key is read only by `src/lib/auth/env.ts`.
   - No `"use client"` module imports `@/lib/auth`, `@supabase/*` or mentions `NEXT_PUBLIC_SUPABASE_URL` (T05 scan; A6).
   - Cookies are httpOnly, so page scripts can't read them.
7. **Analytics:**
   - `maskAnalyticsUrl` now also drops the query and fragment (T12), so even a misconfigured Supabase redirect (`/?code=…`, `#error=…`) can't reach Vercel.
   - No custom events. `/account` URLs carry no identifiers.
- **R36 logging:**
  - Flows log only fixed `account_*` names.
  - Adapters swallow Supabase errors without logging.
  - Route Handlers and actions contain no `console.` (source scans).
  - Console-spy tests assert that no email, password, code, id or `Error` text appears.

## Ops & config
- **New dependency:** `@supabase/ssr` (approved). Pinned exact (`--save-exact`) at the current version at install time (T05 records it).
- **New env var:** `SUPABASE_PUBLISHABLE_KEY` (approved).
  - Set it in Vercel **Production only**, `.env.local` (`npx supabase status -o env` → `PUBLISHABLE_KEY`), `.env.example`, and as a placeholder `sb_publishable_ci_placeholder` in `ci.yml`.
  - `scripts/cloud-supabase.sh` writes it locally in cloud sessions.
  - `VERCEL_ENV` is Vercel's own system variable, read-only. Nothing to set.
- **New npm script** `auth:check` (T13): `node --env-file-if-exists=.env.local scripts/auth-check.mjs`, plain `fetch`, no dependency.
- **Supabase local config** (`supabase/config.toml`, T02):
  - `[auth]`: `additional_redirect_urls` gains `http://localhost:3000/account/google/callback` and `http://127.0.0.1:3000/account/google/callback`. `minimum_password_length = 12`. `enable_signup = true`, `enable_anonymous_sign_ins = false` and `enable_manual_linking = false` are kept.
  - `[auth.hook.before_user_created]`: `enabled = true`, `uri = "pg-functions://postgres/public/hook_before_user_created"`.
  - `[auth.external.google]`: `enabled = true`, `client_id = "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID)"`, `secret = "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET)"`, `skip_nonce_check = false`. T01 confirms GoTrue starts with them unset; if not, `enabled = false` is committed and local Google sign-in means flipping it locally.
  - `[auth.email]`: `enable_confirmations = false` kept, no `smtp` section. `[auth.sms] enabled = false` kept.
- **Scheduled job:** none new. The daily `db:cleanup` gains `purge_old_password_attempts()` (T03).
- **Hosted setup and deploy order (owner, before merge):**
  1. `npx supabase db push`: hook function, triggers, `password_attempts`. It must precede the merge, because the cleanup on `main` calls `purge_old_password_attempts`. If the push refuses a trigger on an `auth` table, stop and send the task back.
  2. Dashboard → Authentication → Hooks → **Before User Created** → Postgres → `public.hook_before_user_created` → enable. Then run `npm run auth:check` against the hosted project (env vars in the shell; `.env.local` untouched) to prove AT7 now. Today the hosted project probably still allows public email sign-up, so this step closes that.
  3. Testers: dashboard Add user with **Auto Confirm User on** (never Invite user, which the hook refuses).
  4. Authentication → Sign In / Providers:
     - "Allow new users to sign up" **on**; anonymous sign-ins **off**; manual linking **off**; phone **off**; every provider except Email and Google **off**.
     - Email: enabled, "Confirm email" **off**, minimum password length **12**.
     - No custom SMTP (Authentication → Emails → SMTP not configured).
  5. Google Cloud (any project; billing not needed for sign-in):
     - an OAuth consent screen in **Testing**, with scopes `openid`, `email`, `profile` only and test users added by hand;
     - an OAuth client (Web application) with the authorized redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`.
  6. Supabase → Google provider: client ID and secret. Authentication → URL Configuration: Site URL `https://dating-concierge-psi.vercel.app`; Redirect URLs **exactly** `https://dating-concierge-psi.vercel.app/account/google/callback` (remove any wildcard).
  7. Authentication → Rate Limits: read and record the values (T13 Notes, R39).
  8. Vercel → `SUPABASE_PUBLISHABLE_KEY` in Production only.
  9. Merge, then run the production manual checks P1–P16, P7a, P17 and P18 (T13 and *Review fixes*).
- **Local Google sign-in** (optional, owner): a Google OAuth client with redirect URI `http://127.0.0.1:55321/auth/v1/callback`, and `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `_SECRET` exported in the shell before `npx supabase start`. These are never app env vars.

## Decisions & risks
- **P1: Cookie name `acct`, path `/account`, enforced in `makeAccountClient`'s `setAll`**, whatever options the library passes. The core `accountCookieOptions` is unit-tested, and T05 tests it with the real library. This satisfies R3/R23/A2 by construction.
- **P2: A proxy matching exactly `/account` refreshes tokens.** Why: rotation during a Server Component render can't write the new refresh token, and after the 10 s reuse interval GoTrue revokes the session. Limited to the account page, so it isn't "site-wide" (A2), and `unstable_doesMiddlewareMatch` tests pin the matcher.
- **P3: `getUser()` on every account page load and action** (one `/user` call; it isn't in GoTrue's rate-limited routes), never `getSession()`/`getClaims()`, because only the server check notices global sign-out or deletion before the JWT expires (R24).
- **P4: The callback exchanges, then immediately refreshes.** A trigger nulls `auth.flow_state` provider tokens. Why: the exchange response carries `provider_token` and an in-memory user, while the refreshed session is rebuilt from the database (photo stripped, no Google tokens). The trigger covers flows abandoned between Google and our callback. Cost: one refresh per sign-in.
- **P5: Photo stripping by `BEFORE` triggers on both auth tables**, rather than our own code, because GoTrue rewrites the metadata on every sign-in, before our callback runs.
- **P6: Public sign-up is blocked by the hook (variant H1, T01)**, plus config switches, as defence in depth.
- **P7: Our own per-email limit**, because Supabase's limits count our server's IP.
  - HMAC-SHA256 of the trimmed, lowercased email, keyed by a value derived from `SUPABASE_SECRET_KEY`. No new env var, and a stolen table doesn't give an unsalted email hash. Rotating the secret key just resets the counters.
  - Reserve-then-forget, atomic under an advisory lock: concurrent guesses can't exceed 10.
  - If the limiter's storage fails, sign-in fails closed.
- **P8: Every password failure is padded to ≥ 1 s.** Why: GoTrue answers an unknown email faster than a wrong password (no bcrypt). Without the pad that's measurable (tens of ms), and the spec asks the plan to note it. With the pad the residual difference is only outliers above 1 s.
- **P9: Google start is a POST Route Handler (a plain HTML form, works pre-hydration); the callback is a GET Route Handler.** A one-shot httpOnly `acct_notice` cookie (`google_failed`, `deleted` or `deleted_google`, max 30 s) carries the outcome to `/account` without a query parameter (R11, R32). The proxy clears it on the page load that shows it, and the success actions clear it, so it doesn't reappear on reload (this replaces the earlier accepted "reappears for 30 s"). The deletion confirmation is rendered by the page (`views/deleted.tsx`) from this notice, so it survives the re-render that clearing the sign-in cookies causes.
- **P10: Sign-in is available iff not `VERCEL_ENV=preview` and both URL and key are set.** Locally or in CI without the key, the account area shows the preview message too (a dev-only state; no new copy).
- **P11: The created date is `en-GB`, UTC** ("22 November 2026"). Near midnight it can differ from the holder's local date by one day; accepted.
- **P12: Analytics URLs drop query and fragment**, a small widening of principle 7 (recorded in CLAUDE.md).
- **P13: Deletion is `auth.admin.deleteUser` with the existing secret-key client** (never the sign-in client), and the user id comes only from `getUser()`. Future account tables must cascade (R33 rule above).
- **P14: `scopes: "openid"`** on `signInWithOAuth`, because GoTrue v2.197.0 sends only `email profile` (T01 F5). Production check P5 confirms the final scope is `openid email profile`.
- **P15: The design snapshot is refreshed first (T00, user decision 2026-11-22).** It adds `GoogleSignInButton.md` per Google's official sign-in branding guidelines (light and dark variants, the official G logo in `assets/google/` with its source and hash, Google's colours as tokens), a `danger` variant in `Button.md`, a brand-book note and a README line. T00b syncs `globals.css`, and T10/T11 build the components from the snapshot. If Google's guidelines can't be fetched, T00 blocks rather than guesses.
- **P16: The landing "Account" link has `prefetch={false}`.**
- **R10 as amended (user decision 2026-11-22): no compensating delete.** Supabase creates the auth user in its own `/auth/v1/callback`, before our exchange. If our exchange fails after Google approved (missing or foreign verifier, expired code, Supabase down between the two steps), a never-signed-in user (`last_sign_in_at` null) may remain, and the next sign-in reaches it. Consent denied or cancelled creates nothing.
- **Risk:** the shared-IP limit lets one flood block all sign-ins for up to 5 minutes (beta-accepted, above).
- **Risk (accepted by the user for beta, 2026-11-22):** during a Supabase outage, auth-js's refresh retries can stall an `/account` load for up to about 30 s before it shows the couldn't-check view.
- **Risk (accepted by the user for beta, 2026-11-22):** a 429 on refresh while the access token is expired makes auth-js drop the session, so that person is signed out and has to sign in again.
- **Risk:** the triggers depend on Supabase-internal tables. A Supabase upgrade that renames columns would break `db push` or sign-in loudly; pgTAP runs locally on every DB change.
- **Risk:** a Google account not on the test-user list usually gets Google's own "access blocked" page and never returns to our callback (the amended AT46 records which). No account is created either way.

## Review fixes (2026-11-22, `fc6afaa..394b61d` on `feat/accounts`)
- **Password input** is validated by `PasswordSignInSchema` (Zod) in `src/lib/core/account.ts`; `parsePasswordSignIn` wraps it.
- **An unreachable password attempt isn't counted:** `signInWithPassword` returns `PasswordCheck`, and on `unreachable` the reserved attempt is forgotten and `account_password_unreachable` is logged. The reply is the same generic failure.
- **The callback acts only with a PKCE verifier cookie** (`isVerifierCookie`); without one it shows the generic failure and leaves any existing sign-in untouched.
- **Canonical host:** `POST /account/google` on a host other than `NEXT_PUBLIC_SITE_URL`'s origin 303s to the canonical `/account` (`canonicalAccountUrl`) and starts nothing, because the verifier cookie must live on the host the callback returns to.
- **No refresh during render:** the proxy's `x-acct-check` header (`ok` / `unreachable`); the page calls `getUser()` only on `ok`.
- **One-shot notice:** `acct_notice` values `google_failed`, `deleted`, `deleted_google`, cleared by the proxy and the success actions; `readNotice` returns an `AccountNotice` and `parseNotice` validates it. `loadAccount` adds a `deleted` view (`views/deleted.tsx`), shown even during an outage unless someone is signed in again.
- **Client helpers** in `src/lib/core/account-client.ts` (no Node imports): `guardSubmit` (a ref guard, so two taps submit once; used by the password form and all three account forms) and `deleteFailureVisible` (a delete failure shows only if it came after the confirmation was reopened). Sign-out buttons and "Delete account" are disabled while a sign-out is pending.

Manual checks added by the review (in the PR, with T13's list):
- **L12 Delete confirmation stays (AT34, AT35):** sign in, Delete account → Delete account. The deleted confirmation shows and stays after the action's re-render; a reload then shows signed out (the notice was cleared).
- **L13 / P17 Cancel Google sign-in (AT13):** Continue with Google, then cancel on Google's page. You get `/account` with "Sign-in didn't work. Please try again.", signed out. A reload shows the plain signed-out view (no message).
- **P18 Non-canonical host (canonical-host fix):** on a Vercel deployment URL other than the production domain (or locally `http://127.0.0.1:3000` when `NEXT_PUBLIC_SITE_URL` is `http://localhost:3000`), click Continue with Google. You land on the canonical `/account`, no Google page opens, and clicking again there starts sign-in normally.

## Acceptance test mapping
Manual checks: **L#** = local (dev server plus local Supabase, password accounts; written out in T13), **P#** = production after merge (D14; written out in T13). All go in the PR.

| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T12 | source + manual | `src/app/accounts-separation.test.ts` "AT1: landing has the Account link and reads no sign-in"; L9 |
| AT2 | T02, T12 | DB + source + manual | `accounts.test.sql` "no public FK to auth.users", "no account columns"; separation scans; L9 |
| AT3 | T12 | source + manual | separation scans; existing session tests stay green; L9 |
| AT4 | T04, T08, T12 | unit + source + manual | `account.test.ts` cookie path; `src/proxy.test.ts` matcher; separation scans; L9 (DevTools: no `acct*` cookie on `/s/…`) |
| AT5 | T12 | source + manual | separation scans; L9 |
| UI and design (spec section) | T00, T00b, T10, T11 | docs + parity + source | refreshed snapshot (T00); `design-tokens.test.ts` green (T00b); components built from it (T10, T11) |
| AT6 | T10 | source + manual | `account-copy.test.ts` signed-out strings, no "Sign up"/"Forgot password?" link; L1 |
| AT7 | T02, T13 | DB + config + script + manual | `accounts.test.sql` hook cases; `src/app/auth-config.test.ts`; `npm run auth:check` local (T13 runs it); P1 hosted |
| AT8 | T13 | script + manual | `auth:check` "owner-created user signs in"; P2 (dashboard Add user, Google tester) |
| AT9 | T04, T07 | unit + manual | `account.test.ts` summarise; `account.test.ts` (flows) "callback: exchange + refresh → signed_in"; P3 |
| AT10 | n/a | manual | P4 |
| AT11 | T01, T08 | verification + manual | T01 Notes (local authorize URL); P5 |
| AT12 | T05, T13 | source + manual | `accounts-privacy.test.ts`; L10 bundle grep; P6 network panel (our origin, Supabase authorize, Supabase `/auth/v1/callback`, Google only) |
| AT13 | T07, T09 | unit + manual | flows "callback failure clears cookies, failed"; route "failed sets notice"; P7 |
| AT13a | T07, T09, T13 | unit + source + manual | flows "AT13a: a failed completion signs out, clears cookies, deletes nothing" (the callback deps have no delete); `account-routes.test.ts` "callback writes nothing to our tables" (no `@/lib/db` import); P7a |
| AT14 | T07, T09 | unit + source + manual | flows console spies; `account-routes.test.ts` "callback reads only code, redirects without query"; L7; P7 |
| AT15 | T07 | unit + manual | flows: bad code / exchange false / exchange throws / refresh false → failed; L7 (bogus code, no verifier) |
| AT16 | T02, T10 | DB + source + manual | `accounts.test.sql` strip cases (insert, update, as `supabase_auth_admin`); `account-copy.test.ts` no `<img` in signed-in; P8 SQL |
| AT17 | T02, T05, T07 | DB + source + unit + manual | `accounts.test.sql` flow_state tokens nulled; `accounts-privacy.test.ts` no `provider_token` in `src`; flows "refresh after exchange"; P8 SQL |
| AT18 | n/a | manual | P9 |
| AT19 | T04, T06, T13 | unit + script + manual | `password-sign-in.test.ts` success; `displayName` null → "No name" (T11 copy); `auth:check`; L1 |
| AT20 | T10 | source + manual | `account-copy.test.ts` "password form posts via action, no method=get"; L1 |
| AT21 | T06, T10 | unit + manual | `password-sign-in.test.ts` every failure kind → identical `{ ok: false }`; L2 |
| AT22 | T06 | unit + manual | "AT22: wrong password and unknown email give equal results and equal padding"; L2 |
| AT23 | T06, T09 | unit + source + manual | console spies; route/action scans; L1 |
| AT24 | T02, T10 | config + source | `auth-config.test.ts` (no SMTP, confirmations off); copy test hint |
| AT25 | T11 | source | `account-copy.test.ts` "no change password/email/name" |
| AT26 | T13 | script + manual | `auth:check` "password reset: old fails, new works"; P10 |
| AT27 | T02, T04, T05 | config + unit + manual | `auth-config.test.ts` "AT27: no session time-box or inactivity timeout"; `accountCookieOptions` keeps `maxAge`; `supabase.test.ts` real cookie `maxAge` ≈ 400 days; P11 (long-running, plus the hosted Sessions settings) |
| AT28 | T04, T05 | unit + manual | cookie options; `supabase.test.ts` real verifier cookie options; L1 DevTools |
| AT29 | T07, T13 | unit + script + manual | flows sign-out; `auth:check` "logged-out token rejected"; L3 |
| AT29a | T07, T09, T11 | unit + source + manual | flows "AT29a: sign-out failure keeps cookies" (no `clearCookies` in sign-out); actions return `{ kind: "failed" }` without redirect; copy test; L3a (auth stopped) |
| AT29b (R43) | T04, T05, T07, T08, T10 | unit + source + manual | `account.test.ts` `classifyAuthError`; `supabase.test.ts` timeout wrapper; flows "unreachable → unreachable view, no cookie change" and "delete while unreachable → failed"; `account-copy.test.ts` unreachable copy; L11 (auth stopped, reload) |
| AT30 | T13 | script + manual | `auth:check` "global sign-out rejects the other session"; L4; P12 |
| AT31 | T04, T11 | unit + source | summarise / `displayName`; copy test three rows only |
| AT32 | n/a | manual | P13 |
| AT33 | T09, T11 | source + manual | `account-routes.test.ts` headers in `next.config.ts`; `reload-on-restore` source test; L6 |
| AT34 | T07 | unit + manual | flows delete success (cookies cleared, google flag); P14 |
| AT35 | T07, T13 | unit + script + manual | flows; `auth:check` "deleted user can't sign in"; L5 |
| AT36 | T11 | source + manual | copy test; L5 |
| AT37 | n/a | manual | P15 |
| AT38 | T02, T07, T11 | DB + unit + source | `accounts.test.sql` cascade fixture; flows "delete fails → nothing cleared, failed"; copy test failure message; L5 (auth stopped) |
| AT39 | T02 | DB + manual | `accounts.test.sql` "deleting an auth user leaves sessions, participants, swipes"; L5 |
| AT40 | T02, T03 | DB + source | `accounts.test.sql` cleanup functions keep a 400-day-idle user; `cleanup-script.test.ts` no `auth` deletes |
| AT41 | T02, T03, T13 | DB + script | schema-wide RLS/grant checks; `password_attempts` denials; `auth:check` "PostgREST denies sessions with the publishable key" |
| AT42 | T05, T06, T07, T09, T12 | source + unit + manual | scans; console spies; P16 (Vercel logs) |
| AT43 | T02, T03 | DB | `accounts.test.sql` column scan; `password_attempts` `columns_are` |
| AT44 | T03, T06 | DB + unit + manual | pgTAP window (10 ok, 11th null, after 15 min ok); flows limited → no Supabase call; P1 records hosted limits |
| AT45 | T04, T06, T07, T10 | unit + manual | `signInAvailable` preview; flows unavailable → no calls; L8; P16 preview |
| AT46 | n/a | manual | P16 (Google's own "access blocked" page, or our generic failure; no account either way) |

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T00 | Design snapshot refresh for accounts | opus | none | A | todo |
| T00b | Sync the refreshed tokens into globals.css | sonnet | T00 | B | todo |
| T01 | Verify Supabase Auth facts locally | opus | none | A | todo |
| T02 | Auth lockdown migration, config and pgTAP | sonnet | T01 | B | todo |
| T03 | Password-attempt limit table and cleanup | sonnet | T02 | C | todo |
| T04 | Core account rules and log names | sonnet | T01 | B | todo |
| T05 | Install @supabase/ssr, env and account client | sonnet | T01, T04 | C | todo |
| T06 | Password sign-in flow | sonnet | T04 | C | todo |
| T07 | Google, sign-out, delete and page flows | sonnet | T04 | C | todo |
| T08 | Server adapters, data layer and proxy | opus | T03, T05, T06, T07 | D | todo |
| T09 | Google routes, account actions and headers | sonnet | T08 | E | todo |
| T10 | Account page: shell, signed-out and unavailable | sonnet | T09, T00b | F | todo |
| T11 | Signed-in actions and deletion UI | sonnet | T10 | G | todo |
| T12 | Landing link, analytics mask and separation scans | sonnet | T08 | F | todo |
| T13 | Auth check script, CLAUDE.md and manual checks | sonnet | T11, T12 | H | todo |

Parallel groups (only in separate worktrees or cloud sessions; one at a time per checkout):
- A: T00 ∥ T01.
- B: T00b (right after T00) ∥ T02 ∥ T04.
- C: T03 (after T02) ∥ T05 ∥ T06 ∥ T07 (after T04). T03 and T02 both regenerate `src/lib/database.types.ts`, so T03 waits for T02.
- F: T10 ∥ T12 (T12 edits `src/app/page.tsx` and `mask-analytics-url.ts`; T10 edits `src/app/account/*` and `text-field.tsx`).

Shared files:
- `log-event.ts`: T04 only.
- `database.types.ts`: T02 then T03.
- `package.json`: T05 then T13.
- `next.config.ts`: T09 only.
- `ui.tsx`: T11 only.
- `text-field.tsx`: T10 only.
- `globals.css`: T00b only (T10/T11 only use its tokens; if a component needs a token T00 didn't add, refresh the snapshot first and send it back).
- `account-copy.test.ts`: T10 then T11.
- `src/lib/db/client.ts`: T08 only.

## User answers (2026-11-22)
1. **R10:** amended by the product-manager (AT13a), with no compensating delete. A never-signed-in Supabase user may remain if our completion fails after Google approved; the next sign-in reaches it.
2. **Sign-out failure:** stay signed in and show "Couldn't sign out. Please try again." This applies to "Sign out" and "Sign out on all devices"; it's R42 / AT29a in the amended spec (commit e48ff66).
3. **Buttons:** refresh the design snapshot first (T00, then T00b); T10 and T11 build from it. The refresh is user-approved.
4. **Attempt rows:** purge on every attempt plus the daily cleanup.
5. **Dashboard "Add user" caught by the hook:** resolved by T01: it isn't (variant H1). No `auth:add-tester` script. Testers are added with Auto Confirm User on; Invite user is refused.

Spec commit e48ff66 also amended AT12 (the Supabase callback hop), AT27 (backed by automated cookie-lifetime and no-time-box checks), AT46 (Google's own error page or our generic failure), R39/A11 (attempt rows purged on every attempt and daily, up to about a day) and added *UI and design* (the snapshot refresh); all are mapped above.

6. **Couldn't-check state (user decision 2026-11-22, closing the R42 gap):** when `getUser()` fails because Supabase Auth can't be reached (network, 5xx, timeout, 429), `/account` shows "Couldn't load your account right now. Please try again." with a "Try again" retry and leaves the cookies untouched. An invalid, expired or revoked sign-in still shows signed-out. Delete during an outage shows the deletion-failure message. Spec R43 and AT29b.
