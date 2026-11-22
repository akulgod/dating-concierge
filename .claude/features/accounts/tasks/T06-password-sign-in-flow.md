# T06: Password sign-in flow

Feature: accounts
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T04
Parallel group: C (with T03, T05, T07)
Covers: AT19 (flow), AT21, AT22, AT23 (flow logging), AT42 (flow logging), AT44 (flow), AT45 (password path)

## Goal
After this task, `handlePasswordSignIn` (DI, unit-tested with fakes) validates the input, enforces the per-email attempt limit, calls Supabase sign-in, and gives every failure the same result after at least 1 s. It never logs anything but fixed names.

## Context to read first
- `CLAUDE.md`: *Stack → src/lib/flows* (DI, no `server-only`/db imports), *Next 16 gotchas* ("Never `console.error(err)`")
- `.claude/features/accounts/spec.md`: R16–R19, R39, A11, AT21, AT22, AT44
- `.claude/features/accounts/plan.md`: *Flows → handlePasswordSignIn*, P7, P8
- `src/lib/core/account.ts` (T04)
- `src/lib/flows/create-session.ts` and `create-session.test.ts` (DI + console-spy pattern)

## Design (copied from plan.md)
File `src/lib/flows/password-sign-in.ts`:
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
4. `id = await beginAttempt(keyFor(p.email))`. A throw → log `account_attempts_failed`, `fail()`. `null` → log `account_password_limited`, `fail()`, with no Supabase call.
5. `ok = await signIn(p.email, p.password)` (a throw → `false`).
6. `ok`: `await forgetAttempt(id)`; a throw → log `account_attempts_failed`, still a success. Return `{ ok: true }` with no padding.
7. `!ok`: log `account_password_failed`, `fail()`.

Every failure returns a fresh object `{ ok: false }` with no other keys. The flow never logs, throws or returns the email, the password or a dependency's error.

## Files
- Create: `src/lib/flows/password-sign-in.ts`, `src/lib/flows/password-sign-in.test.ts`

## Steps
1. Write the tests; see them fail.
2. Implement; `npx vitest run src/lib/flows/password-sign-in.test.ts`; `npm run check`; `npm test`.

## Tests
File `src/lib/flows/password-sign-in.test.ts`. A fake clock: `t = 0`, `now: () => t`, `sleep: vi.fn(async (ms) => { t += ms })`. `signIn` advances `t` by a configurable latency. Fakes are `vi.fn`; `log: vi.fn()`. Valid input: `{ email: " Tester@Example.invalid ", password: "correct horse battery" }`. `keyFor: (e) => "k:" + e`.

Console spies in `beforeEach` (`console.log`, `warn`, `error`, `info`, `debug`). `afterEach`: no console output at all (the fake `log` isn't `logEvent`), and `JSON.stringify(log.mock.calls)` contains none of `tester`, `example`, `correct horse`, `Error`.

- "AT19: success": `signIn` → true. Result `{ ok: true }`. `signIn` called once with `("tester@example.invalid", "correct horse battery")`; `beginAttempt` with `"k:tester@example.invalid"`; `forgetAttempt` with the returned id (7); `sleep` not called; `log` not called.
- "AT21: wrong password / unknown email / Google-only account": `signIn` → false. Result `{ ok: false }`; `log` called once with `"account_password_failed"`; `forgetAttempt` not called.
- "AT21: signIn throws": `signIn` rejects with `new Error("tester@example.invalid secret")` → `{ ok: false }`; the error text never reaches `log` (the afterEach check).
- "AT21: empty password, malformed email, non-string, missing": for each of `{ email: "tester@example.invalid", password: "" }`, `{ email: "nope", password: "x" }`, `{ email: null, password: "x" }`, `{ email: "tester@example.invalid", password: 42 }`, `{}` → `{ ok: false }`; `beginAttempt` and `signIn` not called; `log` not called.
- "AT44: limited": `beginAttempt` → null. Result `{ ok: false }`; `signIn` **not** called (even though the password would be right); `log` called once with `"account_password_limited"`.
- "attempt storage failure fails closed": `beginAttempt` rejects → `{ ok: false }`; `signIn` not called; `log` `"account_attempts_failed"`.
- "forget failure keeps the success": `signIn` true, `forgetAttempt` rejects → `{ ok: true }`; `log` `"account_attempts_failed"`.
- "AT45: unavailable": `available: false` → `{ ok: false }`; no dependency other than `now`/`sleep` called; `log` not called.
- "AT22: every failure looks the same": run five failures (wrong password with `signIn` latency 120 ms, unknown email with latency 5 ms, limited, malformed, unavailable). Each result `toStrictEqual({ ok: false })`, and `Object.keys(result)` is `["ok"]`; each run's total elapsed fake time (`t` at return minus start) is exactly 1000.
- "slow failures aren't padded further": `signIn` latency 1500 → elapsed 1500, `sleep` called with 0 (or not called).
- "results are fresh objects": two failures return objects that are `toStrictEqual` but not `toBe` the same.

## Done when
- [ ] `npx vitest run src/lib/flows/password-sign-in.test.ts` passes; `npm test` green
- [ ] `npm run check` passes
- [ ] One commit on the feature branch: `T06: Password sign-in flow`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The real Supabase adapter, the HMAC secret and the rpc wrappers (T08); the Server Action (T09); the form (T10).

## Notes / blocked reason
