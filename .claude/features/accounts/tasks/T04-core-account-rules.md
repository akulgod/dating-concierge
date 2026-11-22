# T04: Core account rules and log names

Feature: accounts
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01
Parallel group: B (with T02)
Covers: R43 and AT29b (classification), AT4 (cookie path), AT9 (summary), AT19 ("No name" input), AT21 (input rules), AT27 (cookie lifetime kept), AT28 (cookie options), AT31, AT45 (availability)

## Goal
After this task, `src/lib/core/account.ts` holds every pure accounts rule (paths, cookie options, availability, input parsing, attempt key, padding, code and URL checks, account summary), unit-tested, and `LogEvent` has the six fixed `account_*` names.

## Context to read first
- `CLAUDE.md`: *Stack → src/lib/core*, *Next 16 gotchas* ("Never `console.error(err)`", logEvent)
- `.claude/features/accounts/spec.md`: R11, R18, R23, R28, R40, A2, A11
- `.claude/features/accounts/plan.md`: *Fixed values*, *Core rules*, P8, P10, P11
- `src/lib/core/token.ts` (node:crypto use in core), `src/lib/core/log-event.ts`

## Design (copied from plan.md)
Constants: `ACCOUNT_PATH = "/account"`, `GOOGLE_START_PATH = "/account/google"`, `GOOGLE_CALLBACK_PATH = "/account/google/callback"`, `ACCOUNT_COOKIE = "acct"`, `NOTICE_COOKIE = "acct_notice"`, `NOTICE_VALUE = "google_failed"`, `NOTICE_MAX_AGE_S = 30`, `PASSWORD_ATTEMPT_LIMIT = 10`, `PASSWORD_ATTEMPT_WINDOW_MIN = 15`, `PASSWORD_FAIL_MIN_MS = 1000`, `EMAIL_MAX = 254`, `PASSWORD_MAX = 1024`.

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
export type AccountUser = { id: string; email: string | null; created_at: string; user_metadata: unknown; app_metadata: unknown };
export type UserCheck = { kind: "user"; user: AccountUser } | { kind: "none" } | { kind: "unreachable" };
export function classifyAuthError(e: unknown): "none" | "unreachable";
export const AUTH_TIMEOUT_MS = 5000;
```
(`AccountUser` lives here so both `UserCheck` and T07's flows import it; T07 re-exports it.)
Rules:
- `accountCookieOptions(base, secure)` returns exactly `{ path: "/account", httpOnly: true, sameSite: "lax", secure }`, plus `maxAge` if `base?.maxAge` is a number and `expires` if `base?.expires` is a Date. Every other key is dropped.
- `isAccountCookie`: `/^acct(?:-code-verifier)?(?:\.\d{1,3})?$/`.
- `signInAvailable`: `false` if `vercelEnv === "preview"`; `false` if `url` or `key` is missing or `""`; else `true`.
- `parsePasswordSignIn`:
  - `email`: a string; trimmed and lowercased; 3–254 chars; matches `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`.
  - `password`: a string of 1–1024 chars, not trimmed.
  - Else `null`.
- `attemptKey(email, secret)` = `createHmac("sha256", secret).update(email, "utf8").digest("hex")`.
- `failurePadMs(s, n)` = `Math.max(0, 1000 - (n - s))`.
- `isPlausibleAuthCode(c)`: a string matching `/^[A-Za-z0-9._~-]{8,256}$/`.
- `isAuthorizeUrl(url, base)`: both parse with `new URL` (a throw → false); same `origin`; `pathname === "/auth/v1/authorize"`; `provider` param `=== "google"`; `code_challenge` present and non-empty; `code_challenge_method` (lower-cased) `=== "s256"`.
- `providersOf(m)`: if `m` is an object with an array `providers`, its string entries; else if `m.provider` is a string, `[m.provider]`; else `[]`.
- `displayName(m)`: the first of `m.full_name`, `m.name` that is a string with trimmed length 1–200, trimmed; else `null`.
- `formatCreated(iso)`: a string giving a valid Date → `new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d)`; else `null`.
- `classifyAuthError(e)` (couldn't-check state, user decision 2026-11-22): `"none"` when `e` is an object whose `name` is `"AuthSessionMissingError"`, or whose numeric `status` is 400–499 (invalid, expired or revoked sign-in; T01 F4: a revoked or deleted sign-in comes back from `GET /user` as **403** with `code` `session_not_found` or `user_not_found`, never couldn't-check; also `bad_jwt`, `refresh_token_not_found`, …). Everything else is `"unreachable"`: `AuthRetryableFetchError` (network, abort/timeout, 502–504), any `status` ≥ 500, a missing or non-numeric `status`, a non-object, or a thrown exception. Status `429` (rate limited) is `"unreachable"`: the sign-in isn't invalid.
- `summariseAccount(u)`: `null` unless `u.email` is a non-empty string and `formatCreated(u.created_at)` isn't null. Else `{ email, name: displayName(u.user_metadata), created, google: providersOf(u.app_metadata).includes("google"), password: providersOf(u.app_metadata).includes("email") }`. The id is never part of the summary.

`src/lib/core/log-event.ts`: add `| "account_google_failed" | "account_password_failed" | "account_password_limited" | "account_attempts_failed" | "account_sign_out_failed" | "account_delete_failed" | "account_check_failed"` to `LogEvent`. Extend the header comment: "never log emails, names, passwords, auth user ids, sign-in codes, tokens or Supabase error text (accounts R36)".

## Files
- Create: `src/lib/core/account.ts`, `src/lib/core/account.test.ts`
- Modify: `src/lib/core/log-event.ts`

## Steps
1. Write `account.test.ts`; see it fail.
2. Implement; `npx vitest run src/lib/core/account.test.ts`; `npm run check`; `npm test`.

## Tests
File `src/lib/core/account.test.ts`:
- "AT28/AT4: forces account options": `accountCookieOptions({ maxAge: 34560000, path: "/", httpOnly: false, sameSite: "none", domain: "x.com" } as never, true)` deep-equals `{ path: "/account", httpOnly: true, sameSite: "lax", secure: true, maxAge: 34560000 }`.
- "AT27: keeps the library's lifetime": `maxAge: 400 * 24 * 3600` is kept unchanged; `expires` Date kept; `undefined` base → no `maxAge`/`expires` keys.
- "removal keeps maxAge 0": `{ maxAge: 0 }` → `maxAge: 0`.
- "secure follows the flag": `secure: false` when passed false.
- "isAccountCookie": true for `acct`, `acct.0`, `acct.12`, `acct-code-verifier`, `acct-code-verifier.0`; false for `acct_notice`, `p_123`, `sb-127-auth-token`, `acct.`, `acct.1234`, `xacct`, `acct-user`.
- "AT45: preview is off": `{ vercelEnv: "preview", url: "u", key: "k" }` → false; `{ vercelEnv: "production", url: "u", key: "k" }` → true; `{ url: "u", key: "k" }` → true; `{ url: "u", key: "" }` → false; `{ url: undefined, key: "k" }` → false; `{ vercelEnv: "development", url: "u", key: "k" }` → true.
- "parsePasswordSignIn accepts and normalises": `{ email: "  Tester@Example.COM ", password: " pw with spaces " }` → `{ email: "tester@example.com", password: " pw with spaces " }`.
- "AT21: rejects bad input": each → `null`: `email` of `""`, `"no-at"`, `"a@b"`, `"a b@c.d"`, `"x".repeat(250) + "@a.bc"` (> 254), `null`, `42`, a `File`-like object; `password` of `""`, `null`, `"x".repeat(1025)`, `42`.
- "attemptKey is a keyed hex hash": 64 lowercase hex chars; same input and secret → same value; a different secret → different value; never contains the email.
- "failurePadMs": `(0, 200)` → 800; `(0, 1000)` → 0; `(0, 1500)` → 0.
- "isPlausibleAuthCode": true for a UUID and `"abc12345"`; false for `""`, `"short"`, `"has space 123"`, `"a".repeat(257)`, `null`, `123`, `"<script>xx"`.
- "isAuthorizeUrl": base `http://127.0.0.1:55321`:
  - `http://127.0.0.1:55321/auth/v1/authorize?provider=google&redirect_to=x&code_challenge=abc&code_challenge_method=s256` → true; `…method=S256` → true.
  - false for: another origin; path `/auth/v1/authorizeX`; `provider=github`; no `code_challenge`; `code_challenge_method=plain`; `"not a url"`.
- "providersOf": `{ providers: ["email", "google", 3] }` → `["email", "google"]`; `{ provider: "google" }` → `["google"]`; `null`, `"x"`, `{}` → `[]`.
- "AT31: displayName": `{ full_name: " Ada L ", name: "Ada" }` → `"Ada L"`; `{ name: "Ada" }` → `"Ada"`; `{ full_name: "  " , name: "B" }` → `"B"`; `{}`, `null`, `{ name: 5 }`, `{ name: "x".repeat(201) }` → `null`.
- "formatCreated": `"2026-11-22T10:00:00Z"` → `"22 November 2026"`; `"2026-11-22T23:59:00-05:00"` → `"23 November 2026"` (UTC); `"nope"`, `null`, `123` → `null`.
- "AT9: summariseAccount (Google)": `{ email: "a@example.invalid", created_at: "2026-11-22T10:00:00Z", user_metadata: { full_name: "Ada", avatar_url: "https://x" }, app_metadata: { provider: "google", providers: ["google"] }, id: "u1" } as never` → `{ email: "a@example.invalid", name: "Ada", created: "22 November 2026", google: true, password: false }` (no `id`, no avatar key).
- "summariseAccount (password, no name)": `providers: ["email"]`, `user_metadata: {}` → `name: null`, `google: false`, `password: true`.
- "summariseAccount (linked)": `providers: ["email","google"]` → both true.
- "couldn't check: classifyAuthError": `"none"` for `{ name: "AuthSessionMissingError" }`, `{ name: "AuthApiError", status: 401 }`, `{ name: "AuthApiError", status: 403, code: "session_not_found" }`, `{ name: "AuthApiError", status: 403, code: "user_not_found" }`, `{ status: 403, code: "session_not_found" }`, `{ status: 400 }`, `{ status: 404 }`, `{ status: 422 }`. `"unreachable"` for `{ name: "AuthRetryableFetchError", status: 0 }`, `{ name: "AuthRetryableFetchError", status: 503 }`, `{ status: 500 }`, `{ status: 429 }`, `{ name: "AuthUnknownError" }`, `{}`, `null`, `"x"`, `new Error("boom")`.
- "AUTH_TIMEOUT_MS is 5000".
- "summariseAccount refuses": no email, `""` email, a bad `created_at` → `null`.

## Done when
- [ ] `npx vitest run src/lib/core/account.test.ts` passes; `npm test` green
- [ ] `npm run check` passes
- [ ] One commit on the feature branch: `T04: Core account rules and log names`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any Supabase import (T05), flows (T06, T07), UI copy (T10, T11).

## Notes / blocked reason
