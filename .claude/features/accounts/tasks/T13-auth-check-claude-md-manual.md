# T13: Auth check script, CLAUDE.md and manual checks

Feature: accounts
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T11, T12 (and T00, T00b)
Parallel group: H (last)
Covers: AT7, AT8, AT19, AT26, AT29, AT30, AT35, AT41 (script parts, run locally); AT10–AT12, AT16–AT18, AT27, AT32, AT34, AT37, AT44–AT46 (manual P-checks written out for the PR); CLAUDE.md changes from the spec

## Goal
After this task:
- `npm run auth:check` proves the Supabase-level rules against any project (local in this task; hosted by the owner at deploy): public sign-up is closed, owner-created users can sign in, sign-out and deletion end sessions, and PostgREST denies the publishable key;
- CLAUDE.md and `core-loop/spec.md` carry the approved wording;
- this file lists every manual check for the PR.

## Context to read first
- `CLAUDE.md` (all of it: you're editing it)
- `.claude/features/accounts/spec.md`: *Proposed CLAUDE.md changes*, *Beta gate*, AT7, AT8, AT26, AT29, AT30, AT35, AT41, AT46
- `.claude/features/accounts/plan.md`: *Verdicts*, *Ops & config*, P2, P7, P12, *Acceptance test mapping*
- `.claude/features/accounts/tasks/T01-verify-supabase-auth-facts.md` *Notes* (hook variant; F4 status codes)
- `scripts/db-cleanup.mjs` (script style), `package.json`

## Design (copied from plan.md)
**`scripts/auth-check.mjs`** (plain `fetch`, no dependency; `npm run auth:check` = `node --env-file-if-exists=.env.local scripts/auth-check.mjs`):
- Needs `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`; any missing → print which name is missing and exit 1. For a hosted run the owner exports them in the shell (process env wins over `--env-file`).
- Prints only `PASS <check>` / `FAIL <check>` lines and a summary. It never prints emails, passwords, tokens or response bodies, except a FAIL line may include the HTTP status.
- Uses throwaway emails `auth-check-<random hex>@example.invalid` and random 20-char passwords. In a `finally`, it deletes every user it created (admin API) and reports `FAIL cleanup` if it couldn't.
- `pub(path, init)` adds `apikey: <publishable>`; `admin(path, init)` adds `apikey` and `Authorization: Bearer <secret>`. Base `${URL}/auth/v1`.

Checks, in order:
1. "AT7 email sign-up is closed": `POST /signup {email, password}` → not 2xx; then admin `GET /admin/users?per_page=1000` (or a lookup by email) shows no user with that email.
2. "AT7 anonymous sign-in is closed": `POST /signup {}` → not 2xx.
3. "AT7 OTP sign-up is closed": `POST /otp {email: <new>, create_user: true}` → not 2xx, and no user created.
4. "AT7 phone is closed": `POST /otp {phone: "+15555550100"}` → not 2xx.
5. "AT7 other providers are closed": `GET /authorize?provider=github` with `redirect: "manual"` → status ≥ 400, or a redirect whose Location carries `error=`. Either way, not an `https://github.com/` Location.
6. "AT8 owner-created user signs in":
   - admin `POST /admin/users {email, password, email_confirm: true}` → 2xx (variant H1: admin create never calls the hook, T01 F1);
   - `POST /token?grant_type=password {email, password}` → 200 with `access_token`.
7. "AT26 password reset: old fails, new works": admin `PUT /admin/users/{id} {password: new}`; the old password → 400; the new → 200.
8. "AT29 local sign-out ends the session": tokens S1 = sign-in; `POST /logout?scope=local` with S1 → 2xx; `GET /user` with S1's access token → 401/403.
9. "AT30 global sign-out ends every session": S2, S3 = two sign-ins; `POST /logout?scope=global` with S2; `GET /user` with S3's access token → 401/403; `POST /token?grant_type=refresh_token` with S3's refresh token → not 2xx.
10. "AT41 data API denies the publishable key": `GET ${URL}/rest/v1/sessions?select=id&limit=1`, `GET …/rest/v1/password_attempts?select=id&limit=1` and `POST …/rest/v1/rpc/begin_password_attempt {"p_key": "<64 x a>"}`, each with only `apikey: <publishable>`. Each must be 401 or 403 (PostgREST's permission denied for the `anon` role); any 2xx is a FAIL. Record the statuses.
11. "AT35 deleted user can't sign in or use a token": S4 = sign-in; admin `DELETE /admin/users/{id}` → 2xx; `GET /user` with S4 → 401/403/404; password sign-in → 400.

Exit 0 only if every check passed.

Also check "AT7 invite is refused": admin `POST /invite {email: <new>}` → 403 with message "Sign-ups are closed." (the hook's rejection arrives as `error_code: "unknown"`, T01 F2), and no user is created. Expect the same 403 shape in checks 1 and 3.

**Owner notes** (put these in CLAUDE.md under the accounts *Stack* paragraph, and in the PR's deploy steps):
- Create testers with dashboard **Add user**, with **Auto Confirm User on**. GoTrue links a Google sign-in only to a confirmed user; on an unconfirmed one it drops the other identities and the password (T01 F9).
- **Invite user** is refused by the sign-up hook ("Sign-ups are closed."); don't use it.
- The hook's rejection reaches clients as HTTP 403, `error_code: "unknown"`, "Sign-ups are closed.".
- Local GoTrue applies no IP rate limits (`GOTRUE_RATE_LIMIT_HEADER` unset, T01 F8). Locally only our per-email limit is active; hosted limits are read in P1.
- Minimum password length 12 also applies to Add user (T01 F3).

**CLAUDE.md** (apply the spec's *Proposed CLAUDE.md changes* verbatim, then the plan's additions):
- *Roles*, principles 1, 5 and 6 (both edits), *Stack* line and the `SUPABASE_PUBLISHABLE_KEY` paragraph, *Out of scope* line, live-API list: exactly as the spec proposes.
- *Current status*: one line: accounts (Google and owner-created password sign-in, account page, deletion) built on this branch; spec and plan in `.claude/features/accounts/`; deploy order in its plan; the Google OAuth app in Testing mode; D28 gate.
- Principle 7: append "Analytics URLs also drop any query string and fragment (accounts)."
- *Stack*: add bullets:
  - `src/lib/auth/` (`env.ts` the only reader of `SUPABASE_PUBLISHABLE_KEY` and `VERCEL_ENV`; `supabase.ts` the only importer of `@supabase/ssr`, forcing `acct*` cookies to `path=/account`, httpOnly, SameSite=Lax; `server.ts` server-only adapters);
  - `src/lib/core/account.ts`; `src/lib/flows/account.ts` and `password-sign-in.ts`;
  - `src/proxy.ts` (matcher exactly `/account`, token refresh only);
  - `/account`, `POST /account/google`, `GET /account/google/callback` as the other routes;
  - schema additions: hook `hook_before_user_created`, triggers `strip_user_photo` / `strip_identity_photo` / `drop_flow_provider_tokens`, table `password_attempts` with `begin_password_attempt` / `forget_password_attempt` / `purge_old_password_attempts`;
  - `npm run auth:check`.
- *Next 16 gotchas*: add
  - "**Account sign-in is read only under `/account`.** Never import `src/lib/auth` from session code; `accounts-separation.test.ts` enforces it. The proxy matches only `/account`, so tokens refresh there and never during a Server Component render (a lost rotated refresh token signs people out). Call `getUser()`, never `getSession()`/`getClaims()`, on every account request (R24)."
  - "**Tables tied to an account** use `user_id uuid not null references auth.users(id) on delete cascade` and no email/name column, so `auth.admin.deleteUser` removes everything in one statement (accounts R33)."
  - "**Fixed `logEvent` names for accounts**: `account_google_failed`, `account_password_failed`, `account_password_limited`, `account_attempts_failed`, `account_sign_out_failed`, `account_delete_failed`, `account_check_failed`."
- *Design system*: the accounts refresh (`GoogleSignInButton`, the `danger` Button variant, `assets/google/`), which T00 adds to the snapshot; list the new component(s) in the Components bullet.
- *Commands*: `npm run auth:check` (needs the three Supabase vars; creates and deletes throwaway users).
- *Deploy order*: add the accounts order from the plan's *Ops & config* (db push → Before User Created hook → `auth:check` against hosted → providers and URLs → Vercel env (Production only) → merge).
- `db:cleanup` description: add "and password-attempt rows older than 15 minutes".

**`.claude/features/core-loop/spec.md`**: add the history line "2026-11-22: R18 ('no account') superseded for account holders only by the accounts spec; sessions still need no account."

## Files
- Create: `scripts/auth-check.mjs`
- Modify: `package.json` (script only), `CLAUDE.md`, `.claude/features/core-loop/spec.md`, this task file (*Notes*: the run output and the manual checks)

## Steps
1. Write `scripts/auth-check.mjs`; run it against local Supabase (cloud: `bash scripts/cloud-supabase.sh`; `.env.local` has all three vars after T05). Every check must PASS. Paste the output into *Notes*.
2. Edit CLAUDE.md and the core-loop spec.
3. `npm run check`, `npm test`, `npm run build`, `npm run db:test`.
4. Copy the manual-check list below into *Notes → PR manual checks*, marking which L-checks earlier tasks already ran (from their *Notes*).

## Tests
- `npm run auth:check` against local Supabase: all 11 checks PASS (AT7, AT8, AT26, AT29, AT30, AT35, AT41).
- A negative run: temporarily disable the hook (`[auth.hook.before_user_created] enabled = false`, restart auth). Check 1 must FAIL, proving the check bites. Restore the config, restart, and confirm it PASSes again. Note both runs. Don't commit the temporary change.

**Manual checks for the PR** (production after merge unless marked; D14):
- **P1 (AT7, AT44):** right after Ops step 2, the owner runs `NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_PUBLISHABLE_KEY=… SUPABASE_SECRET_KEY=… npm run auth:check` against hosted → all PASS. Record the hosted Rate Limits page values (R39).
- **P2 (AT8):** dashboard → Add user (email, password, Auto Confirm) → sign in on production with it → the account page shows the email, "No name" and today. (Auto Confirm User must be on, see *Owner notes*.) A listed Google tester's first "Continue with Google" creates an account.
- **P3 (AT9):** a listed tester (signed out): "Continue with Google" → consent → back on `/account` signed in with their Google email, name and today's date.
- **P4 (AT10):** the same Google account in a second browser → the same created date; the dashboard shows one user.
- **P5 (AT11):** in DevTools, the redirect to `accounts.google.com` has a `scope` containing exactly `openid`, `email` and `profile` (any order; GoTrue sends `email profile` and our `scopes: "openid"` adds the third, T01 F5), and no `access_type=offline`. If `openid` is missing or another scope appears, stop: back to the senior developer.
- **P6 (AT12):**
  - DevTools during a full Google sign-in: top-level navigations go only to our origin, `<ref>.supabase.co/auth/v1/authorize`, `accounts.google.com`, `<ref>.supabase.co/auth/v1/callback` and back.
  - No script is loaded from `supabase.co`.
  - L10 (local): `npm run build && grep -rlE "sb_publishable|supabase\.co|127\.0\.0\.1:55321|auth/v1" .next/static` prints nothing.
- **P7 (AT13, AT14):**
  - Cancel on Google's consent page → `/account` with no query showing "Sign-in didn't work. Please try again.", signed out, and no new user in the dashboard.
  - Vercel → Logs: the callback request line is there (accepted, R11), and no log line contains the code or Google's error text.
  - Vercel Analytics shows `/account` page views with no query.
- **P7a (AT13a):** with a listed tester who has no account yet, click "Continue with Google". On Google's consent page, open DevTools → Application → Cookies for our origin and delete `acct-code-verifier`, then approve. You land on `/account` with "Sign-in didn't work. Please try again.", signed out, and the dashboard shows that user with no last sign-in. "Continue with Google" again → signed in, with the same created date and one user with that email.
- **P8 (AT16, AT17):** after P3 and a second sign-in, in the SQL editor:
  - `select raw_user_meta_data ? 'picture' or raw_user_meta_data ? 'avatar_url' from auth.users where email = '<tester>'` → false;
  - the same for `auth.identities.identity_data`;
  - `select count(*) from auth.flow_state where provider_access_token is not null or provider_refresh_token is not null` → 0;
  - the page shows no photo.
- **P9 (AT18):** the owner creates a password account for a listed tester's Gmail address. The tester then uses "Continue with Google" → the same account (same created date). The dashboard shows one user with two identities. **If a second user appears, stop: A8 failed; back to the senior developer.**
- **P10 (AT26):** the owner resets a tester's password in the dashboard → the old fails with the generic message, the new works.
- **P11 (AT27, long-running; automated parts in T02/T04/T05):** note the date of a tester's sign-in. Sixty days later, without signing out, `/account` is still signed in. Meanwhile, confirm that Authentication → Sessions has no time-box or inactivity timeout, and that the `acct` cookie's expiry is about 400 days out.
- **P12 (AT30):** the same account signed in with Google on A and with a password on B (P9's account) → "Sign out on all devices" on A → B's next `/account` load is signed out.
- **P13 (AT32):** a tester changes their Google name → next Google sign-in → the new name shows.
- **P14 (AT34):** a Google holder signed in on A and B deletes on A → the confirmation with the Google connections sentence; B signed out on reload; the dashboard has no such user.
- **P15 (AT37):** the same person continues with Google again → a new account with today's date.
- **P16 (AT42, AT45, AT46):**
  - Vercel logs across all of the above contain only `[preferences] account_*` names for accounts, and no email, name, id, code or token.
  - A preview deployment's `/account` shows "Sign-in isn't available on preview builds.", and clicking nothing starts a sign-in.
  - A Google account **not** on the test-user list is refused by Google. Record whether Google returned to our callback (then the generic message) or stopped on its own error page. No user is created either way.
- **L1–L11 (local):** from T10–T12 and above; copy their results.

## Done when
- [x] `npm run auth:check` passes locally (output in *Notes*), and the negative run failed as expected
- [x] CLAUDE.md and `core-loop/spec.md` updated as above
- [x] `npm run check`, `npm test`, `npm run build`, `npm run db:test` pass
- [x] *Notes* hold the PR manual-check list (P1–P16, L1–L11) with what has already been run
- [x] One commit on the feature branch: `T13: Auth check script, CLAUDE.md and manual checks`
- [x] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Running anything against the hosted project (the owner does P1 at deploy), the PR itself (`/ship`), setting spec/plan status.

## Notes / blocked reason

**Built.** `scripts/auth-check.mjs` and the `auth:check` script (package.json). CLAUDE.md edited as the spec and this task propose (Roles, principles 1/5/6/7, Stack line and key paragraph, owner notes, Accounts bullets, routes line, Components, three gotchas plus an accounts deploy-order gotcha, Commands, `db:cleanup`, Out of scope, Current status). `core-loop/spec.md` history line added.

Deviations and notes:
- `.env.local` had no `SUPABASE_PUBLISHABLE_KEY`, so the local runs passed the three vars in the shell (from `npx supabase status -o env`); `.env.local` was not touched. `scripts/cloud-supabase.sh` / T05 evidently don't add it to a pre-existing `.env.local`; add `SUPABASE_PUBLISHABLE_KEY` there for `npm run auth:check` without exports.
- The script has 12 PASS/FAIL lines: the 11 listed checks plus "AT7 invite is refused" (the extra check in the Design).
- Design system: the code component names are `DangerButton` (ui.tsx) and `GoogleButton` (`src/app/account/views/google-button.tsx`, the snapshot's `GoogleSignInButton`); CLAUDE.md says so.

**Local `auth:check` run (hook enabled):**
```
PASS AT7 email sign-up is closed
PASS AT7 anonymous sign-in is closed
PASS AT7 OTP sign-up is closed
PASS AT7 phone is closed
PASS AT7 other providers are closed
PASS AT7 invite is refused
PASS AT8 owner-created user signs in
PASS AT26 password reset: old fails, new works
PASS AT29 local sign-out ends the session
PASS AT30 global sign-out ends every session
PASS AT41 data API denies the publishable key
PASS AT35 deleted user can't sign in or use a token
All checks passed.
```
**Negative run** (`[auth.hook.before_user_created] enabled = false`, auth restarted): `FAIL AT7 email sign-up is closed (status 200)`, `FAIL AT7 OTP sign-up is closed (status 200)`, `FAIL AT7 invite is refused (user was created)`; "3 check(s) failed", exit 1. Cleanup deleted the created users (no `FAIL cleanup`). Config restored (git shows no diff to `supabase/config.toml`), stack restarted, run PASSes again.

**Gates:** `npm run check` ok; `npm test` 78 files / 1266 tests pass; `npm run build` ok; `npm run db:test` all successful (337 tests). L10 (`grep` of `.next/static` for supabase strings) printed nothing: PASS.

**PR manual checks.** Production after merge unless marked. P1 to P16 and P7a are exactly as written in the task file's *Manual checks for the PR* list (P1 includes recording the hosted Rate Limits page values, R39); nothing in P1 to P16 has been run (needs hosted project, Google, a browser). Owner notes for the deploy steps: Add user with Auto Confirm User on; never Invite user; hook rejection = HTTP 403 `error_code: "unknown"`; minimum password 12 (also for Add user); local has no IP rate limits.

Local checks L1 to L11 (definitions in T10, T11, T12 and the plan):
- L1, L2, L7 (full), L11 (T10): not run, need local Supabase plus a browser; the user runs them. L7 partial (bogus callback -> 303 to `/account` with no query) done in T10.
- L8 (preview off): run at curl level in T10 (message shown, no form or button, POST /account/google -> 303 /account, no 55321 requests).
- L3, L3a, L4, L5, L6 (T11): not run; user.
- L9 (T12): not run; user.
- L10 (this task): run, PASS (no match in `.next/static`).
