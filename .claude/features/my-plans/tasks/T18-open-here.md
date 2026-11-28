# T18: Open here on My Plans

Feature: my-plans
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T12, T14, T17
Covers: AT7, AT8, AT19 (account side), AT25, AT27 (no Open on past/ended), AT36, AT50, AT37 (move failure)

## Goal
Live rows on My Plans have "Open"; it always asks first, and "Open here" creates a one-time move code for the holder's own seat (5 per seat per hour), puts it in an httpOnly cookie scoped to that session's link, and sends the browser to `/s/<code>/open`.

## Context to read first
- `CLAUDE.md` (accounts: `getUser()` on every request; ref guards; design system buttons)
- `src/app/account/plans/plans-view.tsx`, `actions.ts` (T11: `plansAction`, list-level `useActionState`)
- `src/lib/flows/my-plans.ts` (`handleRemovePlan` pattern), `src/lib/db/my-plans.ts`, `src/lib/auth/my-plans.ts`
- `src/lib/core/plan-handoff.ts` (`movePath`, `moveCookieName`, `MOVE_COOKIE_MAX_AGE_S`), `src/lib/core/my-plans.ts` (`PlansActionInputSchema`, `PlansActionState`), T14's `begin_seat_move`
- `src/lib/auth/env.ts` (`accountEnv().secure`)

## Design (copied from plan.md)
- `src/lib/db/my-plans.ts`: `beginSeatMove(userId, planId, codeHash): Promise<{ result: "ok" | "limited" | "invalid"; sessionId: string | null; code: string | null }>` via rpc `begin_seat_move`; unexpected shape → `throw new Error("my_plans")`.
- `src/lib/flows/my-plans-move.ts`:
  ```ts
  export async function handleStartMove(deps: {
    available: boolean; auth: Pick<AuthPort, "getUser"> | null;
    newCode(): { token: string; hash: string };
    begin(userId: string, planId: string, codeHash: string): Promise<{ result: "ok" | "limited" | "invalid"; sessionId: string | null; code: string | null }>;
    setMoveCookie(sessionId: string, code: string, token: string): Promise<void>;
    log(e: LogEvent): void;
  }, input: unknown): Promise<PlansActionState | { kind: "signed_out" }>;
  ```
  Parse `PlansActionInputSchema` with `op === "open"` (else failed, no call). Not available / no user → signed_out; unreachable → failed. `begin(user.id, id, hash)`: `invalid` → failed (another account's plan, an ended session, or a removed plan; no log); `limited` → limited; `ok` → `setMoveCookie(sessionId, code, token)` → `{ kind: "open", href: movePath(code) }`. Throw → `log("my_plans_move_failed")`, failed.
- `src/lib/auth/my-plans.ts`: `setMoveCookie(sessionId, code, token)`: `cookies().set(moveCookieName(sessionId), token, { httpOnly: true, sameSite: "lax", secure: accountEnv().secure, path: \`/s/${code}\`, maxAge: MOVE_COOKIE_MAX_AGE_S })`. This is the only cookie the account area sets on a session path; it carries a move code, never a seat secret.
- `src/app/account/plans/actions.ts`: in `plansAction`, `op === "open"` → `r = await handleStartMove({ available, auth, newCode: () => { const t = generateToken(); return { token: t, hash: hashToken(t) }; }, begin: beginSeatMove, setMoveCookie, log: logEvent }, input)`; `signed_out` → `redirect(PLANS_PATH)`; else return `r`.
- `plans-view.tsx`, live rows only (Upcoming or Past, as long as `row.live`):
  - "Open" (`SecondaryButton`) → inline confirmation: `<p className="text-body text-ink">Open this plan here? If it's open on another phone or browser, it moves here and stops working there.</p>`, a form submitting `op=open` and the row id with `PrimaryButton` "Open here", and `SecondaryButton` "Cancel" (closes; nothing sent). The confirmation shows on every Open.
  - When the list's action state becomes `{ kind: "open", href }`: `window.location.assign(href)` once (guard with a ref keyed on that state object).
  - `limited` → "Too many tries. Try again in a while."; `failed` → "That didn't work. Try again." (the existing notice slot).
  - Ended rows never show Open.

## Files
- Create: `src/lib/flows/my-plans-move.ts`, `src/lib/flows/my-plans-move.test.ts`
- Modify: `src/lib/db/my-plans.ts`, `src/lib/auth/my-plans.ts`, `src/app/account/plans/actions.ts`, `src/app/account/plans/plans-view.tsx`, `src/app/account/plans/plans-copy.test.ts`

## Steps
1. Write the flow tests and copy-test additions; see them fail.
2. Implement; `npx vitest run src/lib/flows/my-plans-move.test.ts src/app`; `npm run check`; `npm run build`.
3. Run M13–M17 and M19 from `plan.md` locally with two browser profiles; otherwise list them in the PR.

## Tests
`src/lib/flows/my-plans-move.test.ts` (fake deps; plain names):
- "the holder opens a live plan here": `begin("u1", id, hash)` → `ok` with `("s1", "C0de123456")` → `setMoveCookie("s1", "C0de123456", token)` once, result `{ kind: "open", href: "/s/C0de123456/open" }`.
- "the href carries no code or id": the `href` equals `movePath(code)` and contains no `?`.
- "someone else's plan, an ended plan: nothing": `begin` → `invalid` → failed, `setMoveCookie` not called, nothing logged.
- "five an hour": `begin` → `limited` → `{ kind: "limited" }`, `setMoveCookie` not called.
- "a storage failure": `begin` throws → failed, `log("my_plans_move_failed")` once, no cookie.
- "bad input": `op: "remove"`, a non-uuid id → failed, `begin` not called.
- "signed out": `getUser` none → `signed_out`; no `begin`.

`plans-copy.test.ts` additions: `plans-view.tsx` contains "Open", the confirmation sentence verbatim, "Open here", "Cancel", `window.location.assign(`; the Open button is inside the `row.live` branch only. `src/lib/auth/my-plans.ts` contains `moveCookieName(sessionId)`, `httpOnly: true`, `maxAge: MOVE_COOKIE_MAX_AGE_S`, and doesn't contain `participantCookieName`, `setParticipantCookie`, `newParticipantToken` or `p_`.

Manual (for the PR): M13, M14, M15, M16, M17, M19; and M11's move part.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` and `npm run build` pass
- [ ] One commit on the feature branch: `T18: Open here on My Plans`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The redemption route (T17) and the moved screen (T16).

## Notes / blocked reason
- Touched outside the list: `src/app/account/account-copy.test.ts` (its banned-word scan for "phone" now ignores the mandated sentence "another phone or browser").
- The flow returns failed for `ok` with a null session id or code. Manual checks M13-M17, M19 not run (no browser profiles here); list in PR.
