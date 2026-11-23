# T05: Install @supabase/ssr, env and account client

Feature: accounts
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01, T04
Parallel group: C (with T03, T06, T07)
Covers: AT29b (auth-call timeout, R43), AT12 (source part), AT27 (cookie lifetime), AT17 (no `provider_token` in src), AT28 (real-library cookie options), AT42 (scan part); plan verdict "httpOnly cookies on the account path"

## Goal
After this task, `@supabase/ssr` is installed and pinned, `SUPABASE_PUBLISHABLE_KEY` is documented and wired, and `makeAccountClient` (the only importer of `@supabase/ssr`) builds a server-side client whose every cookie is `acct*`, `path=/account`, httpOnly, SameSite=Lax and Secure in production. Source scans keep the key and library out of browser code.

## Context to read first
- `CLAUDE.md`: principles 6 and 7; *Stack*; *Commands*; *Cloud sessions*; "No new dependencies… without the user's OK" (this one is approved: spec D2, D12)
- `.claude/features/accounts/spec.md`: R9, R17, R23, D12, A2, A6
- `.claude/features/accounts/plan.md`: *Verdicts → @supabase/ssr*, *Server logic → Env and client*, *Ops & config*
- `src/lib/core/account.ts` (T04), `src/lib/db/client.ts`, `src/app/places-privacy.test.ts` (scan pattern), `.env.example`, `.github/workflows/ci.yml`, `scripts/cloud-supabase.sh`
- After installing: `node_modules/@supabase/ssr/dist/main/createServerClient.d.ts` and `dist/main/types.d.ts` (the `cookies`/`cookieOptions` types; how `cookieOptions.name` becomes the storage key)

## Design (copied from plan.md)
`src/lib/auth/env.ts` (no `server-only`; the only `src/` reader of `SUPABASE_PUBLISHABLE_KEY` and `VERCEL_ENV`):
```ts
export function accountEnv(): { available: boolean; url: string | undefined; key: string | undefined; siteUrl: string | undefined; secure: boolean };
```
- `url` = `process.env.NEXT_PUBLIC_SUPABASE_URL`; `key` = `process.env.SUPABASE_PUBLISHABLE_KEY`; `siteUrl` = `process.env.NEXT_PUBLIC_SITE_URL`.
- `secure` = `process.env.NODE_ENV === "production"`; `available` = `signInAvailable({ vercelEnv: process.env.VERCEL_ENV, url, key })`.
- Read on every call (no module-level caching), so tests can stub env.

`src/lib/auth/supabase.ts` (no `server-only`; the only importer of `@supabase/ssr`):
```ts
export type CookieJar = { getAll(): { name: string; value: string }[]; setAll(list: { name: string; value: string; options: AccountCookieOptions }[]): void };
export function makeAccountClient(jar: CookieJar): SupabaseClient | null; // null when !accountEnv().available
```
`createServerClient(url, key, { … })` with:
- `cookies.getAll: () => jar.getAll().filter((c) => isAccountCookie(c.name))`;
- `cookies.setAll: (list) => jar.setAll(list.map((c) => ({ name: c.name, value: c.value, options: accountCookieOptions(c.options, secure) })))`;
- `cookieOptions: { name: ACCOUNT_COOKIE, path: ACCOUNT_PATH, httpOnly: true, sameSite: "lax", secure }`;
- `auth: { flowType: "pkce", autoRefreshToken: false, persistSession: true, detectSessionInUrl: false }`;
- `global.fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(AUTH_TIMEOUT_MS)]) : AbortSignal.timeout(AUTH_TIMEOUT_MS) })` (couldn't-check state: a hung Supabase becomes a retryable error after 5 s). Export it as `timedFetch` from `supabase.ts` for the test.

Ignore any second `headers` argument to `setAll`. If `cookieOptions.name` doesn't set the storage key in the installed version, pass `auth.storageKey: ACCOUNT_COOKIE` as well (record it).

Config and env:
- `npm install @supabase/ssr@latest --save-exact`, keeping `@supabase/supabase-js` at 2.119.0. If npm wants to change it to satisfy a peer range, stop and mark `blocked`.
- `.env.example`: after `SUPABASE_SECRET_KEY`, add
  ```
  # Server only. Publishable key for the account sign-in client (accounts spec D12). Local value:
  # PUBLISHABLE_KEY from `npx supabase status -o env`. Set in Vercel Production only (sign-in is off
  # on Preview), never NEXT_PUBLIC_*, never sent to the browser.
  SUPABASE_PUBLISHABLE_KEY=
  ```
- `.github/workflows/ci.yml` `app.env`: `SUPABASE_PUBLISHABLE_KEY: sb_publishable_ci_placeholder`.
- `scripts/cloud-supabase.sh`: the `eval` line also extracts `PUBLISHABLE_KEY`, and `.env.local` gains `SUPABASE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY` (local-only key).

## Files
- Create: `src/lib/auth/env.ts`, `src/lib/auth/supabase.ts`, `src/lib/auth/supabase.test.ts`, `src/app/accounts-privacy.test.ts`
- Modify: `package.json`, `package-lock.json`, `.env.example`, `.github/workflows/ci.yml`, `scripts/cloud-supabase.sh`

(More than 5 files, but four are one-line config edits.)

## Steps
1. Install the package; record the exact version in *Notes*.
2. Write both tests; see them fail.
3. Implement `env.ts`, `supabase.ts`; config edits.
4. `npm run check`, `npm test`, `npm run build`.

## Tests
File `src/lib/auth/supabase.test.ts`. No network: `signInWithOAuth` builds the URL locally. Use `vi.stubEnv` for `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:55321`, `SUPABASE_PUBLISHABLE_KEY=sb_publishable_test`, `NODE_ENV=production`, and unset `VERCEL_ENV`; `vi.unstubAllEnvs()` after each test. Also stub `globalThis.fetch` with a `vi.fn` that throws, so any network attempt fails the test.
- "AT28: the PKCE verifier cookie is account-scoped and httpOnly":
  - Fake jar `{ getAll: () => [], setAll: vi.fn() }`. `c = makeAccountClient(jar)!`; `r = await c.auth.signInWithOAuth({ provider: "google", options: { redirectTo: "http://localhost:3000/account/google/callback", skipBrowserRedirect: true } })`.
  - `r.error` is null.
  - `isAuthorizeUrl(r.data.url!, "http://127.0.0.1:55321")` is true.
  - `jar.setAll` was called, and among all written cookies there's one named `acct-code-verifier` whose options deep-equal `{ path: "/account", httpOnly: true, sameSite: "lax", secure: true, maxAge: <whatever number the library passed> }` (assert the keys and the four fixed values).
  - `fetch` was never called.
  - If the library never calls `setAll` for the verifier, mark `blocked` (plan verdict fails).
- "AT27: long browser lifetime": the `acct-code-verifier` write's `maxAge` is at least `399 * 24 * 3600` (the library's ~400-day default, which our options keep). If the installed version uses a shorter verifier lifetime, record the value and instead assert, through a fake `setAll` during `exchangeCodeForSession`-free code paths, that `accountCookieOptions` keeps whatever lifetime is given (T04 covers it). Note which.
- "every written cookie is an account cookie": every name passed to `setAll` satisfies `isAccountCookie`.
- "getAll hides other cookies": `supabase.ts` also exports `accountCookiesOf(list: { name: string; value: string }[])` = `list.filter((c) => isAccountCookie(c.name))`, and `makeAccountClient`'s `getAll` uses it. `accountCookiesOf([{ name: "p_123", value: "x" }, { name: "acct", value: "a" }, { name: "acct_notice", value: "google_failed" }, { name: "acct.0", value: "b" }])` → only `acct` and `acct.0`.
- "couldn't check: auth calls time out": `timedFetch` with a stubbed `globalThis.fetch` that never resolves but rejects when its `signal` aborts, under `vi.useFakeTimers()` → advancing 5000 ms rejects with an abort/timeout error; a caller's own aborted signal also aborts it. Then, with that hanging fetch, `makeAccountClient(jar with an acct cookie holding a syntactically valid session)!.auth.getUser()` resolves with an `error` that `classifyAuthError` maps to `"unreachable"` (if building a fake session is impractical with the installed version, keep only the `timedFetch` cases and note it).
- "AT45: unavailable on preview": `VERCEL_ENV=preview` → `makeAccountClient(jar)` is `null`; missing key → `null`.
- "accountEnv reads at call time": change the stubbed env between two calls → the values follow.

File `src/app/accounts-privacy.test.ts` (scan `src/` like `places-privacy.test.ts`; skip `*.test.ts` files where the scanned literal would appear, splitting literals as that file does):
- "AT12/A6: publishable key only in auth/env.ts": files containing `SUPABASE_PUBLISHABLE_KEY` = `["src/lib/auth/env.ts"]`.
- "VERCEL_ENV only in auth/env.ts": the same check.
- "AT12: @supabase/ssr only in auth/supabase.ts": files containing `@supabase/ssr` = `["src/lib/auth/supabase.ts"]`.
- "AT12: no browser module touches Supabase": no file whose first statement is `"use client"` contains `@supabase/`, `@/lib/auth`, `NEXT_PUBLIC_SUPABASE_URL`, `@/lib/db` or `SUPABASE_`.
- "no NEXT_PUBLIC key": no file contains `NEXT_PUBLIC_SUPABASE_PUBLISHABLE` or `NEXT_PUBLIC_SUPABASE_ANON`.
- "AT17/R14: provider tokens never read": no file contains `provider_token` or `provider_refresh_token`.
- "R14/R8: no offline Google access": no file contains `access_type` or `offline`. (`offline` may legitimately appear elsewhere; if it does, scope this check to `src/lib/auth` and `src/app/account`.)

## Done when
- [ ] `npx vitest run src/lib/auth/supabase.test.ts src/app/accounts-privacy.test.ts` passes; `npm test` green
- [ ] `npm run check` and `npm run build` pass
- [ ] `package.json` pins `@supabase/ssr` to an exact version (no `^`); the version is noted below
- [ ] One commit on the feature branch: `T05: Install @supabase/ssr, env and account client`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `next/headers` wiring and adapters (T08), the proxy (T08), any route or UI.

## Notes / blocked reason

- Installed `@supabase/ssr` **0.12.7** (exact); `@supabase/supabase-js` stays 2.119.0.
- `cookieOptions.name: "acct"` sets the storage key; no `auth.storageKey` needed.
- The library does call `setAll` for the verifier. AT27: `acct-code-verifier` maxAge is the library's ~400-day default (asserted >= 399 days).
- **Deviation (T04 file touched):** 0.12.7 also writes `acct-flows-code-verifier` (index of pending flows) and `acct-flow-<id>-code-verifier` (per-flow slot) next to `acct-code-verifier`. T04's `isAccountCookie` didn't match them, so `getAll` would have hidden them. Widened the regex in `src/lib/core/account.ts` (and its test) to accept those two names, with optional `.n` chunk suffix. Later tasks: these cookies exist and must be cleared on sign-out/callback like `acct*` (T08 should use `isAccountCookie` to find them).
- Privacy scan "no browser module touches Supabase" ignores `import type` lines (two existing client files import the `DeckActivity` type from `@/lib/db/swipes`; type-only, erased at build).
- Timeout tests mock `AbortSignal.timeout` onto fake timers (Node's native one isn't driven by them). The hung `getUser` classification case is included.
