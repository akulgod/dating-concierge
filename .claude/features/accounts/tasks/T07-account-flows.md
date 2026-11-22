# T07: Google, sign-out, delete and page flows

Feature: accounts
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T04
Parallel group: C (with T03, T05, T06)
Covers: R43 and AT29b (flow), AT9 (flow), AT13, AT13a (flow), AT14 (flow), AT15, AT17 (refresh after exchange), AT29 (flow), AT29a (flow), AT34 (flow), AT35 (flow), AT38 (failure flow), AT42 (flow logging), AT45 (flows)

## Goal
After this task, `src/lib/flows/account.ts` holds the DI flows for the account page (`loadAccount`), Google start and callback, sign-out (local/global) and deletion, all unit-tested with fakes. None of them logs anything but fixed names.

## Context to read first
- `CLAUDE.md`: *Stack → src/lib/flows*, *Next 16 gotchas* (logging)
- `.claude/features/accounts/spec.md`: R9–R12, R14, R24–R26, R29–R33
- `.claude/features/accounts/plan.md`: *Flows → Account flows*, P3, P4, P9, P13
- `src/lib/core/account.ts` (T04), `src/lib/flows/create-session.test.ts` (console-spy pattern)

## Design (copied from plan.md)
```ts
export type { AccountUser, UserCheck } from "@/lib/core/account"; // defined in T04
export type AuthPort = {
  getUser(): Promise<UserCheck>;
  startGoogle(redirectTo: string): Promise<string | null>;
  exchangeCode(code: string): Promise<boolean>;
  refresh(): Promise<boolean>;
  signOut(scope: "local" | "global"): Promise<boolean>;
  signInWithPassword(email: string, password: string): Promise<boolean>;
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
  - `r = await getUser()` (a throw → `{ kind: "unreachable" }`).
  - `unreachable` → log `account_check_failed`, return `{ kind: "unreachable" }`.
  - `user` and `summariseAccount(r.user)` non-null → `signed_in`; otherwise → `signed_out` with `googleFailed = notice`.
- `handleGoogleStart`:
  - `!available` or no auth → `unavailable` (no call).
  - `url = await startGoogle(redirectTo)` (a throw → null). `url` null or `!isAuthorizeUrl(url, supabaseUrl)` → log `account_google_failed`, `failed`.
  - Else `redirect` to `url`.
- `handleGoogleCallback`:
  - `!available` or no auth → `unavailable` (no call).
  - If `isPlausibleAuthCode(code)` and `await exchangeCode(code)` and `await refresh()` (each throw → false; short-circuit in that order) → `signed_in`.
  - Otherwise: `await signOut("local")` (result and throw ignored), `await clearCookies()` (throw ignored), log `account_google_failed`, `failed`.
- `handleSignOut`: no auth → `{ ok: true }`. `ok = await signOut(scope)` (a throw → false); `!ok` → log `account_sign_out_failed`. Return `{ ok }`.
- `handleDeleteAccount`:
  - `r = await getUser()` (a throw → `unreachable`). `none` → `signed_out` (no delete). `unreachable` → log `account_check_failed`, `failed` (no delete, no cookie change). `u = r.user`.
  - `google = providersOf(u.app_metadata).includes("google")`.
  - `ok = await deleteUser(u.id)` (a throw → false). `!ok` → log `account_delete_failed`, `failed`; `clearCookies` **not** called.
  - `ok` → `await clearCookies()` (throw ignored) → `{ kind: "deleted", google }`.

## Files
- Create: `src/lib/flows/account.ts`, `src/lib/flows/account.test.ts`

## Steps
1. Write the tests; see them fail.
2. Implement; `npx vitest run src/lib/flows/account.test.ts`; `npm run check`; `npm test`.

## Tests
File `src/lib/flows/account.test.ts`.
- Console spies as in `create-session.test.ts`: no console output.
- `afterEach`: `JSON.stringify(log.mock.calls)` contains none of `u-1`, `ada@`, `code-`, `Error`, `ya29`.
- Fixture user `U = { id: "u-1", email: "ada@example.invalid", created_at: "2026-11-22T10:00:00Z", user_metadata: { full_name: "Ada" }, app_metadata: { providers: ["google"] } }`.
- Valid code `"code-0f8e7c1a-2b3d"`. Supabase URL `http://127.0.0.1:55321`; a good authorize URL `http://127.0.0.1:55321/auth/v1/authorize?provider=google&code_challenge=abc&code_challenge_method=s256&redirect_to=x`.

`loadAccount`:
- "AT45: unavailable": `available: false` → `{ kind: "unavailable" }`, `getUser` not called; `auth: null` → the same.
- "AT9/AT31: signed in": `getUser` → `{ kind: "user", user: U }` → `{ kind: "signed_in", account: { email: "ada@example.invalid", name: "Ada", created: "22 November 2026", google: true, password: false } }`. The result contains no `id`.
- "signed out": `getUser` → `{ kind: "none" }` and `notice: false` → `{ kind: "signed_out", googleFailed: false }`; `notice: true` → `googleFailed: true`.
- "a broken user is signed out": `getUser` → `{ kind: "user", user: { ...U, email: null } }` → `signed_out`.
- "couldn't check: unreachable": `getUser` → `{ kind: "unreachable" }` → `{ kind: "unreachable" }`, log `"account_check_failed"` once; `notice: true` doesn't change it.
- "a revoked sign-in is signed out, not couldn't-check": `getUser` → `{ kind: "none" }` (what T08's adapter returns for 403 `session_not_found` / `user_not_found`, T01 F4) → `signed_out`, and `account_check_failed` isn't logged.
- "couldn't check: getUser throws" → `{ kind: "unreachable" }` (not signed out).

`handleGoogleStart`:
- "AT9: redirects to Supabase authorize": `startGoogle` → the good URL → `{ kind: "redirect", to: <url> }`; `startGoogle` called with `redirectTo` exactly.
- "AT15: start failure": `startGoogle` → null, rejects, or returns `https://evil.example/auth/v1/authorize?provider=google&code_challenge=a&code_challenge_method=s256` → `{ kind: "failed" }`, log `"account_google_failed"` once each.
- "AT45: unavailable": no `startGoogle` call.

`handleGoogleCallback`:
- "AT9/AT17: exchange then refresh": both true → `{ kind: "signed_in" }`; `exchangeCode` called with the code before `refresh` (call order via `mock.invocationCallOrder`); `signOut` and `clearCookies` not called; no log.
- "AT13/AT15: each failure is the same": for each case:
  - code `null` (consent denied: Supabase sends `error` and no code);
  - code `""`, `"short"`, `"bad code with spaces"`;
  - `exchangeCode` → false (reused / expired code, missing / foreign verifier);
  - `exchangeCode` rejects (Supabase unreachable);
  - `exchangeCode` true and `refresh` false;
  - `refresh` rejects.

  Each returns `{ kind: "failed" }`; `signOut` called once with `"local"`; `clearCookies` called once; log `"account_google_failed"` once. For the invalid codes, `exchangeCode` isn't called.
- "AT13a: a failed completion after Google approved deletes nothing": `exchangeCode` → false. The result is `{ kind: "failed" }`, `signOut("local")` and `clearCookies` are called, and that's all: the callback deps type has no `deleteUser` (a `// @ts-expect-error` passing `deleteUser` in an object literal for `handleGoogleCallback` deps fails to compile), and the source of `handleGoogleCallback` in `account.ts` contains no `delete`. (R10 as amended: Supabase may keep a never-signed-in user, which the next sign-in reaches.)
- "failure survives cleanup errors": `signOut` and `clearCookies` both reject → still `{ kind: "failed" }`, no rejection.
- "AT45: unavailable": no calls.
- "AT14: takes only the code": the function's arity is 2, and the source of `account.ts` contains no `error_description`.

`handleSignOut`:
- "AT29: local": `signOut` true → `{ ok: true }`, called with `"local"`, no log.
- "AT30: global": called with `"global"`.
- "AT29a/R42: failure keeps the sign-in": for `"local"` and `"global"`, `signOut` false or rejects → `{ ok: false }`, log `"account_sign_out_failed"`; the deps have no `clearCookies` (sign-out never clears cookies itself; `@supabase/ssr` keeps them on a network error). A retry with `signOut` → true gives `{ ok: true }`.
- "no auth": `{ ok: true }`.

`handleDeleteAccount`:
- "AT34: deletes the caller's own user": `getUser` → `{ kind: "user", user: U }`; `deleteUser` true → `{ kind: "deleted", google: true }`; `deleteUser` called once with `"u-1"`; `clearCookies` called once, after `deleteUser`.
- "AT35: password account": `app_metadata: { providers: ["email"] }` in the user → `google: false`.
- "AT38: deletion fails → nothing removed": `deleteUser` false, and separately rejects → `{ kind: "failed" }`; `clearCookies` not called; log `"account_delete_failed"`.
- "signed out": `getUser` → `{ kind: "none" }` → `{ kind: "signed_out" }`; `deleteUser` not called.
- "couldn't check: delete while unreachable": `getUser` → `{ kind: "unreachable" }` (and separately rejects) → `{ kind: "failed" }`; `deleteUser` and `clearCookies` not called; log `"account_check_failed"`.
- "cookie clearing error after delete is still deleted": `clearCookies` rejects → `deleted`.

## Done when
- [ ] `npx vitest run src/lib/flows/account.test.ts` passes; `npm test` green
- [ ] `npm run check` passes
- [ ] One commit on the feature branch: `T07: Google, sign-out, delete and page flows`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The password flow (T06), real adapters (T08), routes and actions (T09), UI (T10, T11).

## Notes / blocked reason
