# T08: My Plans data layer and account flows

Feature: my-plans
Status: done
Model: sonnet
Depends on: T02, T03, T05
Covers: AT1 (redeem), AT10 (remove), AT14, AT18 (notices), AT34 (load), AT37 (load and save failures), AT16 (scan updates)

## Goal
The account side can load a holder's saved plans as `PlanRowData`, remove one, and redeem a save code, through dependency-injected flows unit-tested with fakes, a `server-only` data layer filtered by `user_id`, and a `server-only` loader in `src/lib/auth/`.

## Context to read first
- `CLAUDE.md` (accounts: `getUser()` on every request, never in render unless the proxy said `ok`; "Tables tied to an account"; fixed log names; account code lives where session code can't import it)
- `src/lib/flows/interests.ts` + `interests.test.ts` (the exact load pattern to copy), `src/lib/auth/interests.ts`, `src/lib/auth/server.ts` (`authPort`, `readNotice`, `setNotice`, `NOTICE_COOKIE`, `accountCookieOptions`), `src/lib/db/accounts.ts` (error style)
- `src/lib/core/my-plans.ts` and `src/lib/core/plan-handoff.ts` (T03), `src/lib/plan-seat.ts` (T05: `loadSeatStatus`, `recordFinalMatches`)
- `src/app/accounts-separation.test.ts` (you extend it here)

## Design (copied from plan.md)
`src/lib/db/my-plans.ts` (`server-only`; every query filters `user_id`; errors → `throw new Error("my_plans")`, never the PostgrestError):
- `listSavedPlans(userId): Promise<SavedPlanRecord[]>`: `saved_plans` `select("id, participant_id, saved_at, occasion, time_block, time_start, time_end, plan_day, group_size, match_source, match_ids, match_kinds")`, `.eq("user_id", userId)`, `.order("saved_at", { ascending: false })`; map with `snapshotSetup(row)`; unknown `match_source`/kind → throw.
- `getSavedPlan(userId, planId): Promise<SavedPlanRecord | null>`: same select, `.eq("user_id", userId).eq("id", planId).maybeSingle()`.
- `removeSavedPlan(userId, planId): Promise<{ removed: boolean; live: boolean }>`: `.delete().eq("id", planId).eq("user_id", userId).select("participant_id")`; `removed = data.length === 1`, `live = data[0]?.participant_id != null`.
- `redeemPlanSave(codeHash, userId): Promise<{ result: "saved" | "already" | "invalid"; sessionId: string | null }>`: rpc `redeem_plan_save`; unexpected shape → throw.
- `beginMatchRequest(userId): Promise<boolean>`: rpc `begin_plan_match_request` (used by T12).

`src/lib/flows/my-plans.ts` (no `server-only`, no db imports; `AuthPort` type from `./account`):
```ts
export type PlansView =
  | { kind: "unavailable" } | { kind: "unreachable" } | { kind: "load_failed" }
  | { kind: "signed_out"; pendingSave: boolean; googleFailed: boolean }
  | { kind: "signed_in"; rows: PlanRowData[]; notice: "plan_saved" | "plan_already" | "plan_save_failed" | null };
export async function loadMyPlans(deps: {
  available: boolean; auth: Pick<AuthPort, "getUser"> | null; proxyCheck: string | null;
  notice: PlansNotice; pendingSave: boolean;
  list(userId: string): Promise<SavedPlanRecord[]>;
  seat(participantId: string): Promise<SeatStatus | null>;
  log(e: LogEvent): void;
}): Promise<PlansView>;
```
- Not available or `auth` null → unavailable. `proxyCheck !== "ok"` → `log("account_check_failed")`, unreachable (never calls `getUser`). `getUser` throws/unreachable → same. No user or `summariseAccount(user) === null` → `signed_out { pendingSave, googleFailed: notice === "google_failed" }`.
- `list` throws, or any `seat` throws → `log("my_plans_load_failed")`, load_failed (no partial list).
- `rows = records.map(r => toPlanRow(r, r.participantId ? seats.get(r.participantId) : null))`; `notice` = the notice unless it is `google_failed` (→ null).
- No dependency reaches Google Places, OpenAI, pool building or deck building.

```ts
export async function handleRemovePlan(deps: {
  available: boolean; auth: Pick<AuthPort, "getUser"> | null;
  remove(userId: string, planId: string): Promise<{ removed: boolean; live: boolean }>;
}, input: unknown): Promise<PlansActionState | { kind: "signed_out" }>;
```
- `PlansActionInputSchema` parse fails or `op !== "remove"` → failed. Not available / no user → signed_out. Unreachable → failed. `remove` → `removed ? { kind: "removed", live } : { kind: "failed" }`; throw → failed.

```ts
export async function handleSaveRedeem(deps: {
  available: boolean; auth: Pick<AuthPort, "getUser"> | null; token: string | null;
  hash(token: string): string;
  redeem(codeHash: string, userId: string): Promise<{ result: "saved" | "already" | "invalid"; sessionId: string | null }>;
  recordMatches(sessionId: string): Promise<void>;   // never throws (recordFinalMatches)
  log(e: LogEvent): void;
}): Promise<{ kind: "no_code" | "unavailable" | "signed_out" | "unreachable" } | { kind: "done"; notice: "plan_saved" | "plan_already" | "plan_save_failed" }>;
```
- `token` null → `no_code` (no auth call). Not available → unavailable. `getUser` unreachable → unreachable. No user → signed_out.
- `redeem(hash(token), user.id)`: `saved` → `await recordMatches(sessionId)` then `{ done, plan_saved }`; `already` → `plan_already`; `invalid` → `plan_save_failed`; throw → `log("my_plans_save_failed")`, `plan_save_failed`.

`src/lib/auth/my-plans.ts` (`server-only`):
- `loadPlansView()`: `await connection()`; `proxyCheck = (await headers()).get(PROXY_CHECK_HEADER)`; `notice = parsePlansNotice(cookies().get(NOTICE_COOKIE)?.value)`; `pendingSave = await hasPendingSave()`; `loadMyPlans({ available: accountEnv().available, auth: await authPort(), proxyCheck, notice, pendingSave, list: listSavedPlans, seat: loadSeatStatus, log: logEvent })` with seats loaded for each record that has a participant.
- `hasPendingSave(): Promise<boolean>`: the `SAVE_COOKIE` value passes `isWellFormedToken`.
- `readSaveToken(): Promise<string | null>` (well-formed or null), `clearSaveCookie()`: `cookies().set(SAVE_COOKIE, "", accountCookieOptions({ maxAge: 0 }, accountEnv().secure))`, `setPlansNotice(value)`: `cookies().set(NOTICE_COOKIE, value, accountCookieOptions({ maxAge: NOTICE_MAX_AGE_S }, accountEnv().secure))`.

`src/app/accounts-separation.test.ts`:
- Exclude the new account files from the session list `S`: add `"my-plans.ts"` and any `my-plans-*.ts` to the `src/lib/flows` exceptions (change the filter to also drop files whose name starts with `my-plans`), and `"my-plans.ts"` to the `src/lib/db` exceptions.
- New test "session code never imports My Plans account code": `hits(S, ["core/my-plans", "flows/my-plans", "db/my-plans", "auth/my-plans", "saved_plans", "plan_match_requests", "redeem_plan_save"])` is `[]`.
- New test "My Plans loading never reaches Google or OpenAI": `src/lib/flows/my-plans.ts`, `src/lib/auth/my-plans.ts`, `src/lib/flows/plan-seat.ts` and `src/lib/plan-seat.ts` contain none of `@/lib/places`, `@/lib/llm`, `ensure-pool`, `ensure-participant-deck`, `savePoolFallback`, `setParticipantDeckIfUnset`.
- New test "every saved-plan query is scoped to the holder": in `src/lib/db/my-plans.ts`, every `.from("saved_plans")` chain is followed by `.eq("user_id", userId)` before the next `.from(` / end of function (simple check: the count of `.eq("user_id", userId)` ≥ the count of `.from("saved_plans")`), and the file contains no `email`, `name:` or `area_text`.

## Files
- Create: `src/lib/db/my-plans.ts`, `src/lib/flows/my-plans.ts`, `src/lib/flows/my-plans.test.ts`, `src/lib/auth/my-plans.ts`
- Modify: `src/app/accounts-separation.test.ts`

## Steps
1. Write `my-plans.test.ts` and the separation-test additions; see them fail.
2. Implement the four modules; `npx vitest run src/lib/flows/my-plans.test.ts src/app/accounts-separation.test.ts`; `npm run check`; `npm test`.

## Tests
`src/lib/flows/my-plans.test.ts` (fake `auth.getUser` returning `{ kind: "user", user: { id: "u1", email: "a@example.invalid", created_at: "2026-11-01T00:00:00Z", user_metadata: {}, app_metadata: { providers: ["email"] } } }`; plain names):
- "signed out: no plan data": `getUser` → `{ kind: "none" }` → `{ kind: "signed_out", pendingSave: false, googleFailed: false }`; `list` never called. With `pendingSave: true` → `pendingSave: true`; with notice `google_failed` → `googleFailed: true`.
- "no proxy check: couldn't check": `proxyCheck: null` → unreachable, `getUser` not called, `account_check_failed` logged.
- "lists only this holder's plans": `list` is called once with `"u1"`; two records (one with participant `p1`, one ended) and `seat("p1")` → a `SeatStatus` → two rows equal to `toPlanRow` of each; `seat` is called only for `p1`.
- "a seat whose session has ended is a past row": `seat` returns null → that row has `live: null` and `ended` from its matches.
- "load failures show the couldn't-load view": `list` throws → `{ kind: "load_failed" }` and `log("my_plans_load_failed")` once; `seat` throws → the same.
- "the notice reaches the list": notice `plan_saved` → `notice: "plan_saved"`; `google_failed` while signed in → `notice: null`.
- "remove: only own plans": `remove` is called with `("u1", <id>)`; `{ removed: true, live: true }` → `{ kind: "removed", live: true }`; `{ removed: false }` (another account's id) → failed; a non-uuid → failed without calling `remove`; `op: "open"` → failed; signed out → `signed_out`.
- "save redeemed signed in": token `t`, `hash("t")` = `"h"`; `redeem("h", "u1")` → saved with `sessionId: "s1"` → `recordMatches("s1")` called once, result `{ kind: "done", notice: "plan_saved" }`.
- "already saved here": `already` → `plan_already`, `recordMatches` not called.
- "taken, expired or replayed: one generic failure": `invalid` → `plan_save_failed`, `recordMatches` not called, nothing logged.
- "a storage failure on save": `redeem` throws → `plan_save_failed`, `log("my_plans_save_failed")` once.
- "no code: nothing happens": `token: null` → `no_code`, `getUser` not called.
- "signed out with a code keeps it for after sign-in": `getUser` none → `signed_out`, `redeem` not called.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/my-plans.test.ts src/app/accounts-separation.test.ts` passes; `npm test` passes
- [ ] One commit on the feature branch: `T08: My Plans data layer and account flows`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Routes, proxy, page and UI (T09–T11). Show matches flows (T12). Moving seats (T18).

## Notes / blocked reason
No deviations. `handleRemovePlan` validates input before checking availability (invalid input is `failed` even when signed out). `loadMyPlans` calls `seat` once per distinct participant. `src/lib/auth/my-plans.ts` also exports `readSaveToken`, `hasPendingSave`, `clearSaveCookie`, `setPlansNotice` for T09. The loader imports `loadSeatStatus` from `src/lib/plan-seat.ts`.
