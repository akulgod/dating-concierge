# T08: Server adapters, data layer and proxy

Feature: accounts
Status: done <!-- todo → in-progress → done | blocked -->
Model: opus <!-- wiring @supabase/ssr's cookie writes and token refresh into Next 16's proxy, Server Components and Server Actions; mistakes here are silent security bugs (a lost rotated refresh token signs people out; a cookie on the wrong path reaches session pages), and the behaviour must be checked against local GoTrue -->
Depends on: T03, T05, T06, T07
Parallel group: D
Covers: R43 and AT29b (adapter classification), AT4 (proxy matcher), AT28 (local cookie check), AT29/AT30 (adapter part); prepares AT19, AT34, AT35, AT44

## Goal
After this task:
- `src/lib/auth/server.ts` exposes the real `AuthPort`, cookie helpers and `loadAccountView()`;
- `src/lib/db/accounts.ts` deletes auth users and wraps the attempt functions;
- `src/lib/db/client.ts` derives the attempt HMAC secret;
- `src/proxy.ts` refreshes tokens on exactly `/account`.

Nothing is wired to a route yet.

## Context to read first
- `CLAUDE.md`: *Next 16 gotchas* (cookies only in Server Actions / Route Handlers; `server-only` in Vitest; Cache Components), principle 6
- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md` (matcher, cookies, *Unit testing*, *Runtime*: Node by default)
- `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/cookies.md`
- `node_modules/@supabase/ssr/dist/main/createServerClient.d.ts` and its `README` (server client, `setAll` semantics, the proxy/middleware refresh pattern)
- `.claude/features/accounts/plan.md`: *Server logic* (Server adapters, Data layer, Proxy), P1–P4, P7, P13
- `.claude/features/accounts/tasks/T01-verify-supabase-auth-facts.md` *Notes* (P14 `scopes` correction, F4: revoked/deleted sign-ins give 403 `session_not_found` / `user_not_found`)
- `src/lib/auth/env.ts`, `src/lib/auth/supabase.ts` (T05), `src/lib/flows/account.ts` (T07), `src/lib/core/account.ts` (T04), `src/lib/db/client.ts`, `src/lib/participant.ts`

## Design (copied from plan.md)
`src/lib/auth/server.ts` (`import "server-only"`):
- `accountClient()`: `const store = await cookies()`; `makeAccountClient({ getAll: () => store.getAll(), setAll: (list) => { try { for (const c of list) store.set(c.name, c.value, c.options) } catch { /* Server Component render: the proxy has already refreshed */ } } })`.
- `authPort(): Promise<AuthPort | null>` (`null` when unavailable). Adapters never throw (each wrapped → its failure value), never return or log `error` objects, never touch `provider_token`:
  - `getUser` → `c.auth.getUser()`: `data.user` without `error` → `{ kind: "user", user: { id, email, created_at, user_metadata, app_metadata } }`; an `error` → `{ kind: classifyAuthError(error) }` (T04); a throw → `{ kind: "unreachable" }`. Never clear cookies for `unreachable`; auth-js keeps the stored session on retryable errors.
  - `startGoogle(redirectTo)` → `c.auth.signInWithOAuth({ provider: "google", options: { redirectTo, skipBrowserRedirect: true } })` **with `scopes: "openid"`** in `options` (T01 F5: GoTrue v2.197.0's Google provider sends only `email profile`; ours appends `openid`) → `data.url` or `null`.
  - `exchangeCode(code)` → `!(await c.auth.exchangeCodeForSession(code)).error`.
  - `refresh()` → `!(await c.auth.refreshSession()).error`.
  - `signOut(scope)` → `!(await c.auth.signOut({ scope })).error`.
  - `signInWithPassword(email, password)` → `!(await c.auth.signInWithPassword({ email, password })).error`.
- `clearAccountCookies()`: for every `store.getAll()` cookie with `isAccountCookie(name)`, `store.set(name, "", accountCookieOptions({ maxAge: 0 }, secure))`.
- `readNotice(): Promise<boolean>`: the `NOTICE_COOKIE` value `=== NOTICE_VALUE`. `setNotice(): Promise<void>`: `store.set(NOTICE_COOKIE, NOTICE_VALUE, accountCookieOptions({ maxAge: NOTICE_MAX_AGE_S }, secure))`.
- `loadAccountView(): Promise<AccountView>` = `loadAccount({ available: accountEnv().available, auth: await authPort(), notice: await readNotice(), log: logEvent })`.
- `googleRedirectTo(): string` = `` `${siteUrl.replace(/\/$/, "")}${GOOGLE_CALLBACK_PATH}` ``.

`src/lib/db/accounts.ts` (`import "server-only"`):
- `deleteAuthUser(id: string): Promise<boolean>` → `!(await db().auth.admin.deleteUser(id)).error` (hard delete; a throw → `false`).
- `beginPasswordAttempt(key: string): Promise<number | null>` → `db().rpc("begin_password_attempt", { p_key: key })`. An error → `throw new Error("password_attempts")`. Else `data === null ? null : Number(data)`.
- `forgetPasswordAttempt(id: number): Promise<void>` → rpc `forget_password_attempt` `{ p_id: id }`; an error → `throw new Error("password_attempts")`.
- `passwordAttemptSecret(): Uint8Array` → `derivedSecret("accounts password-attempt key v1")`.

`src/lib/db/client.ts` gains `export function derivedSecret(label: string): Buffer` = `createHash("sha256").update(label + "\0" + key).digest()`. It reads `SUPABASE_SECRET_KEY` and throws the existing message if unset. `client.ts` stays the only `src/` reader of the secret key.

`src/proxy.ts`:
```ts
export const config = { matcher: ["/account"] };
export async function proxy(request: NextRequest): Promise<NextResponse>;
```
- `if (!accountEnv().available) return NextResponse.next()`.
- `let response = NextResponse.next({ request })`, then `makeAccountClient` with:
  - `getAll`: `request.cookies.getAll()`;
  - `setAll`: `request.cookies.set(name, value)` for each, then `response = NextResponse.next({ request })` and `response.cookies.set(name, value, options)` for each.
- `await client.auth.getUser()`; return `response`.
- Everything in try/catch → `NextResponse.next()`. No logging, no redirect, no header changes.
- It imports only `next/server`, `@/lib/auth/env`, `@/lib/auth/supabase` (no `server-only`, no `@/lib/db`).
- No `middleware.ts` anywhere.

## Files
- Create: `src/lib/auth/server.ts`, `src/lib/db/accounts.ts`, `src/proxy.ts`, `src/proxy.test.ts`
- Modify: `src/lib/db/client.ts`

## Steps
1. Write `src/proxy.test.ts`; see it fail.
2. Implement the three modules and the `client.ts` export.
3. `npm run check`, `npm test`, `npm run build`. The build output must list `ƒ Proxy (Middleware)` (or the Next 16 equivalent); note the line.
4. Local check against GoTrue (cloud: `bash scripts/cloud-supabase.sh`; it writes `SUPABASE_PUBLISHABLE_KEY` after T05):
   - Create a confirmed user with a 12+ char password through the admin API (`curl -X POST $API_URL/auth/v1/admin/users -H "apikey: $SECRET_KEY" -H "Authorization: Bearer $SECRET_KEY" -d '{"email":"t08@example.invalid","password":"…","email_confirm":true}'`).
   - With a throwaway scratch Route Handler **not committed**, or a tiny Node script that imports nothing server-only, confirm that `makeAccountClient` + `signInWithPassword` writes `acct` (possibly `acct.0`…) cookies with the account options. Record the cookie names and sizes.
   - Authorize URL: `startGoogle` returns a URL whose `scopes` query param (Supabase's, URL-encoded) contains `openid`. Record it. (Google's final `scope` can't be seen locally in cloud, T01 F5; production check P5 in T13 confirms `openid email profile`.)
   - Couldn't-check classification: with a signed-in client, stop the auth container (`docker stop supabase_auth_<project_id>`) and call `getUser()` → record the error's `name`/`status` and confirm `classifyAuthError` gives `"unreachable"`; restart auth, sign the user out globally, call `getUser()` with the old cookies → expect 403 `session_not_found` and confirm `"none"`; after deleting a user, expect 403 `user_not_found` → `"none"` (T01 F4). Also confirm that a proxy refresh attempt during the outage leaves the `acct*` cookies unchanged (no `Set-Cookie` clearing them). If either mapping is wrong, fix `classifyAuthError`'s rule only if the fix is mechanical (a status or name), else block.
   - Delete the user. Record findings in *Notes*.

   The full end-to-end check happens in T10/T11 (L1–L6).

## Tests
File `src/proxy.test.ts`:
- Use `unstable_doesMiddlewareMatch` from `next/experimental/testing/server` with `config` from `./proxy` and `nextConfig` from `../next.config`. (If the helper needs a different import in Next 16.4.6, follow `proxy.md` § Unit testing; note it.)
- "AT4: runs on the account page": `url: "/account"` → true.
- "AT4: never on session or other routes": false for `/`, `/s/AbCdEf12`, `/s/AbCdEf12/photo/1?t=x`, `/s/AbCdEf12/card/1`, `/area-suggestions`, `/account/google`, `/account/google/callback?code=x`, `/accounts`, `/accountx`, `/_next/static/chunk.js`.
- "matcher is exactly one path": `config.matcher` deep-equals `["/account"]`.
- "unavailable passes through without Supabase": with `vi.stubEnv("VERCEL_ENV", "preview")` and a spied `globalThis.fetch`, `await proxy(new NextRequest("http://localhost/account", { headers: { cookie: "acct=x" } }))` → its `headers.get("x-middleware-next")` is `"1"` (or `NextResponse.next()` equivalent), and `fetch` is not called.
- "no session cookie, no network": with env available (stub URL + key, `VERCEL_ENV` unset), a request with no cookies → passes through and `fetch` isn't called (auth-js returns "no session" locally).
- Source scan in the same file: `src/proxy.ts` contains no `console.`, no `@/lib/db`, no `server-only`, no `redirect`. There's no `src/middleware.ts`.

`server.ts` and `db/accounts.ts` can't be imported in Vitest (`server-only`). Their behaviour is covered by T06/T07 (flows) and the local checks above. Add a source scan to `src/proxy.test.ts`: `src/lib/auth/server.ts` and `src/lib/db/accounts.ts` contain no `console.`, no `logEvent`, no `provider_token`, and every `.error` use is a boolean check (no `error.message`).

## Done when
- [x] `npx vitest run src/proxy.test.ts` passes; `npm test` green
- [x] `npm run check` and `npm run build` pass (proxy line noted below)
- [x] Local cookie check done and noted (names, path, httpOnly, chunking)
- [x] One commit on the feature branch: `T08: Server adapters, data layer and proxy`
- [x] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Route Handlers, Server Actions and `next.config.ts` headers (T09); UI (T10, T11).

## Notes / blocked reason
- **Build:** `npm run build` lists `ƒ Proxy (Middleware)`. `unstable_doesMiddlewareMatch` imported from `next/experimental/testing/server` as written; it works in Next 16.4.6.
- **Test-design deviation:** the plan has `loadAccountView` pass `log: logEvent` to T07's `loadAccount`, so `server.ts` must import `logEvent`. The source scan therefore forbids *calls* (`logEvent(`) in `server.ts` and `db/accounts.ts`, not the identifier. It also forbids `error.message|code|status|name`, `.error.` and `.error?.`, and requires `import "server-only"`.
- `startGoogle` returns `null` when `signInWithOAuth` gives an `error` (as well as when it throws); `getUser` maps `data.user === null` without an error to `none`. `email` is mapped `?? null` (the `AccountUser` type).
- `src/lib/db/client.ts`: the missing-key message became a shared `MISSING` constant, so `db()` and `derivedSecret()` throw the same text.
- The first comment in `server.ts` must not name the ssr package: `accounts-privacy.test.ts` (AT12) scans for that string anywhere in source.
- **Local checks** (local GoTrue, a scratch Vitest file that wasn't committed, deleted; the user `t08@example.invalid` was created via the admin API and deleted; verified absent afterwards):
  - Password sign-in through `makeAccountClient` writes one cookie, `acct` (2515 chars, no chunking at this size; `@supabase/ssr` chunks at 3180), options `{ path: "/account", httpOnly: true, sameSite: "lax", secure: false (NODE_ENV test), maxAge: 34560000 }`.
  - `signInWithOAuth(..., scopes: "openid")`: the authorize URL is `/auth/v1/authorize?provider&redirect_to&scopes&code_challenge&code_challenge_method` with `scopes=openid`. PKCE cookies written: `acct-flow-<32 hex>-code-verifier`, `acct-flows-code-verifier`, `acct-code-verifier`.
  - Proxy with a fresh session: no `Set-Cookie`. Proxy with `expires_at` forced into the past: it refreshes and sets a rotated `acct` (path `/account`, httpOnly, lax, maxAge 34560000), and forwards the cookie to the render (`x-middleware-override-headers` includes `cookie`).
  - Auth container stopped: `getUser()` gives `AuthRetryableFetchError`, status 0 → `unreachable`; no cookie writes. Proxy with an expired session during the outage: no `Set-Cookie` (cookies kept), and it passes through (`x-middleware-next: 1`).
  - After `signOut({ scope: "global" })`, `getUser()` with the old cookies: GoTrue's 403 `session_not_found` is turned by auth-js (`lib/fetch.js`) into `AuthSessionMissingError` with status **400**, not an `AuthApiError` 403 → `none` (by name). auth-js also removes the stored session then (in a Server Component that write is swallowed by `accountClient`'s try/catch; in the proxy it would clear the cookies, which is correct for a signed-out user).
  - After the admin delete, `getUser()`: `AuthApiError`, 403, code `user_not_found` → `none`.
  - No change to `classifyAuthError` was needed.
