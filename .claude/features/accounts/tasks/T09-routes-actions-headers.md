# T09: Google routes, account actions and headers

Feature: accounts
Status: done
Model: sonnet
Depends on: T08
Parallel group: E
Covers: AT13 (route), AT13a (route), AT14 (route), AT29a (action), AT23 (route/action scans), AT33 (headers), AT42 (scans), AT45 (route part)

## Goal
After this task:
- `POST /account/google` starts Google sign-in;
- `GET /account/google/callback` completes it and always lands on `/account` with no query;
- `src/app/account/actions.ts` holds the four Server Actions;
- `next.config.ts` makes every `/account` response private and unstorable.

## Context to read first
- `CLAUDE.md`: *Next 16 gotchas* ("`use server` files may only export async functions", "Call `redirect()` outside try/catch", Route Handlers under Cache Components)
- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md`
- `.claude/features/accounts/plan.md`: *Route Handlers and Server Actions*, P9
- `src/app/area-suggestions/route.ts` (headers, try/catch), `src/app/actions.ts` (Server Action style), `next.config.ts`
- `src/lib/auth/server.ts`, `src/lib/db/accounts.ts` (T08); `src/lib/flows/account.ts` (T07); `src/lib/flows/password-sign-in.ts` (T06)

## Design (copied from plan.md)
**`src/app/account/google/route.ts`**: `export async function POST(request: Request): Promise<Response>`.
- `r = await handleGoogleStart({ available, auth: await authPort(), redirectTo: googleRedirectTo(), supabaseUrl: accountEnv().url ?? "", log: logEvent })`.
- `redirect` → `NextResponse.redirect(r.to, 303)`.
- `unavailable` → `NextResponse.redirect(new URL(ACCOUNT_PATH, request.url), 303)`.
- `failed` → `await setNotice()`, then the same.
- Every response sets `Cache-Control: private, no-store` and `Referrer-Policy: no-referrer`. Any throw → `setNotice()` (itself in try/catch), then the 303 to `/account`.
- No GET export.

**`src/app/account/google/callback/route.ts`**: `export async function GET(request: NextRequest): Promise<Response>`.
- `code = request.nextUrl.searchParams.get("code")`. Nothing else is read from the URL.
- `r = await handleGoogleCallback({ available, auth: await authPort(), clearCookies: clearAccountCookies, log: logEvent }, code)`; `r.kind === "failed"` → `await setNotice()`.
- Always `NextResponse.redirect(new URL(ACCOUNT_PATH, request.url), 303)` with the same two headers. The URL is built from the bare path, so there's no query (R11). Any throw → `setNotice()`, then the same redirect.

**`src/app/account/actions.ts`** (`"use server"`; async exports only; types come from `@/lib/core/account`):
- `signInWithPassword(_prev: PasswordFormState, formData: FormData): Promise<PasswordFormState>` runs `handlePasswordSignIn` with deps:
  - `available: accountEnv().available`;
  - `signIn: async (e, p) => (await authPort())?.signInWithPassword(e, p) ?? false`;
  - `beginAttempt: beginPasswordAttempt`, `forgetAttempt: forgetPasswordAttempt`;
  - `keyFor: (e) => attemptKey(e, passwordAttemptSecret())`;
  - `now: () => Date.now()`, `sleep: (ms) => new Promise((r) => setTimeout(r, ms))`, `log: logEvent`;
  - input `{ email: formData.get("email"), password: formData.get("password") }`.

  `ok` → `redirect(ACCOUNT_PATH)`, outside any try. Else `return { failed: true }`.
- `signOut(_prev: AccountActionState, _fd: FormData): Promise<AccountActionState>` → `handleSignOut({ auth: await authPort(), log: logEvent }, "local")`; `ok` → `redirect(ACCOUNT_PATH)`; else `{ kind: "failed" }`.
- `signOutEverywhere` is the same with `"global"`.
- `deleteAccount(_prev: AccountActionState, _fd: FormData): Promise<AccountActionState>` → `handleDeleteAccount({ auth: await authPort(), deleteUser: deleteAuthUser, clearCookies: clearAccountCookies, log: logEvent })`:
  - `signed_out` → `redirect(ACCOUNT_PATH)`;
  - `deleted` → `{ kind: "deleted", google }`;
  - `failed` → `{ kind: "failed" }`.

**`next.config.ts`** `headers()` gains two entries:
```ts
{ source: "/account", headers: [
  { key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" },
  { key: "Referrer-Policy", value: "same-origin" } ] },
{ source: "/account/:path*", headers: [ /* the same two */ ] },
```
The comment: accounts R27; `same-origin`, not `no-referrer`, for the same pre-hydration Server Action reason as `/s/:code`.

## Files
- Create: `src/app/account/google/route.ts`, `src/app/account/google/callback/route.ts`, `src/app/account/actions.ts`, `src/app/account/account-routes.test.ts`
- Modify: `next.config.ts`

## Steps
1. Write the tests; see them fail.
2. Implement; `npm run check`, `npm test`, `npm run build`. Note the route lines for `/account/google` and `/account/google/callback` (both `ƒ`).
3. Local check (dev server plus local Supabase with the Google provider config from T02):
   - `curl -si -X POST http://localhost:3000/account/google`:
     - 303 with `Location` starting `http://127.0.0.1:55321/auth/v1/authorize?provider=google`;
     - a `Set-Cookie: acct-code-verifier=…; Path=/account; HttpOnly; SameSite=lax`;
     - `Cache-Control: private, no-store`.
   - `curl -si 'http://localhost:3000/account/google/callback?code=bogus-code-123&error=x&error_description=y'`:
     - 303 to `http://localhost:3000/account` exactly;
     - `Set-Cookie: acct_notice=google_failed; Path=/account; …; HttpOnly`;
     - the dev-server output contains `[preferences] account_google_failed` and nothing with `bogus` or `error_description`.

   Paste trimmed output into *Notes*.

## Tests
File `src/app/account/account-routes.test.ts` (source scans with `readFileSync`, plus a config import):
- "callback reads only the code" (AT14): `callback/route.ts` contains `searchParams.get("code")` exactly once and no other `searchParams.` use; it does not contain the literal `"error"`, `error_description`, `request.url +`, `.search` or `console.`.
- "callback lands on /account with no query" (R11): it contains `new URL(ACCOUNT_PATH, request.url)`, and no string literal with `?`.
- "AT13a: the callback writes nothing to our tables": `callback/route.ts` doesn't import `@/lib/db` or `deleteAuthUser`.
- "AT29a/R42: a failed sign-out doesn't redirect": in `actions.ts`, `signOut` and `signOutEverywhere` call `redirect` only when `ok` is true, and return `{ kind: "failed" }` otherwise; neither calls `clearAccountCookies`.
- "start is POST-only": `google/route.ts` exports `POST` and no `GET`.
- "private, no-store and no-referrer on both handlers": both files contain `"private, no-store"` and `"no-referrer"`.
- "actions are async functions only": every `export` in `actions.ts` is `export async function`; it starts with `"use server"`.
- "AT23: actions never log or echo credentials": `actions.ts` contains no `console.` and no `formData.get("email")` outside the `handlePasswordSignIn` call; its return statements are only `{ failed: true }`, `{ kind: "failed" }` and `{ kind: "deleted", google }`. Assert with a regex over `return {`.
- "redirect is outside try": `actions.ts` contains no `try {` (the flows already catch).
- "AT33/R27: account headers": `(await nextConfig.headers!())` has entries for `/account` and `/account/:path*`, each with `Cache-Control` containing `no-store` and `private`, and `Referrer-Policy` `same-origin`.
- "secret-key client only for deletion": `src/lib/auth/server.ts` doesn't import `@/lib/db/client`; `src/app/account/actions.ts` imports `deleteAuthUser` from `@/lib/db/accounts`.

## Done when
- [ ] `npx vitest run src/app/account/account-routes.test.ts` passes; `npm test` green
- [ ] `npm run check` and `npm run build` pass
- [ ] Local curl checks done and noted
- [ ] One commit on the feature branch: `T09: Google routes, account actions and headers`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The page and views (T10, T11), the landing link (T12).

## Notes / blocked reason
- **Build:** `npm run build` lists `ƒ /account/google` and `ƒ /account/google/callback`.
- **Local check** (dev server with the local Supabase URL and publishable key passed as env vars on the command line; `.env.local` untouched):
  - `POST /account/google` gave 303 to `http://127.0.0.1:55321/auth/v1/authorize?provider=google&redirect_to=http%3A%2F%2Flocalhost%3A3000%2Faccount%2Fgoogle%2Fcallback&scopes=openid&code_challenge=...&code_challenge_method=s256`, and three PKCE cookies (`acct-flow-<hex>-code-verifier`, `acct-flows-code-verifier`, `acct-code-verifier`), each `Path=/account; HttpOnly; SameSite=lax`.
  - Callback with `?code=bogus-code-123&error=x&error_description=y` gave 303 to `http://localhost:3000/account` exactly, `Set-Cookie: acct_notice=google_failed; Path=/account; Max-Age=30; HttpOnly; SameSite=lax`. Dev log: `[preferences] account_google_failed` only; no `bogus` or `error_description`.
  - **Deviation to note:** on the wire both responses carry the `next.config.ts` headers (`Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`, `Referrer-Policy: same-origin`), which override the handlers' own `private, no-store` and `no-referrer`. The task's curl expectation of `Cache-Control: private, no-store` is therefore met in spirit (private and unstorable), not literally. The handlers' own headers stay as a fallback and are what the source test checks.
  - Route redirects use `NextResponse.redirect(url, { status: 303, headers })`.
