# T06: Save start on the session side

Feature: my-plans
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01, T03
Covers: AT15 (flow), AT17, AT23 (flow), AT36 (no code in a URL), AT50

## Goal
A Server Action on `/s/<code>` (`startSave`) creates a one-time save code for the caller's own seat, at most 10 per seat per hour, and puts it in an httpOnly cookie scoped to `/account`, without reading the sign-in or importing any account code.

## Context to read first
- `CLAUDE.md` (participant cookie path; `"use server"` files export only async functions; Server Actions call `loadSessionView` and act only on its view; never `console.error` errors; session code never imports account code)
- `src/lib/core/plan-handoff.ts` (T03: `canSave`, `SAVE_COOKIE`, `SAVE_COOKIE_PATH`, `SAVE_COOKIE_MAX_AGE_S`, `SaveStartState`)
- `src/lib/participant.ts` (cookie-setting pattern), `src/lib/core/token.ts` (`generateToken`, `hashToken`)
- `src/app/s/[code]/actions.ts` (how actions wire flows), `src/lib/flows/submit-picks.ts` (DI flow style)
- `src/app/accounts-separation.test.ts` (scans this task's files must keep passing: no "account" anywhere under `src/app/s`, no `@/lib/auth`, no `user_id`)

## Design (copied from plan.md)
- `src/lib/flows/plan-save.ts`:
  ```ts
  export type StartSaveDeps = {
    loadView(code: string): Promise<{ view: View; kind: GroupKind; callerId: string | null }>;
    newCode(): { token: string; hash: string };
    beginSave(participantId: string, codeHash: string): Promise<"ok" | "limited">;
    setSaveCookie(token: string): Promise<void>;
    log(e: LogEvent): void;
  };
  export async function handleStartSave(deps: StartSaveDeps, code: unknown): Promise<SaveStartState>;
  ```
  1. `code` not a string passing `isValidCode` → `{ kind: "not_allowed" }`.
  2. In one `try`: `v = await deps.loadView(code)`; `!v.callerId || !canSave(v.view, v.kind)` → `not_allowed` (no code created). `{ token, hash } = deps.newCode()`; `r = await deps.beginSave(v.callerId, hash)`; `limited` → `{ kind: "limited" }` (no cookie). `ok` → `await deps.setSaveCookie(token)` → `{ kind: "ok" }`.
  3. `catch` → `deps.log("my_plans_save_failed")`, `{ kind: "failed" }`. Never logs the code, token or error.
- `src/lib/db/plan-save.ts` (`server-only`): `beginPlanSave(participantId, codeHash): Promise<"ok" | "limited">` via `db().rpc("begin_plan_save", { p_participant, p_code_hash })`; error or any other value → `throw new Error("plan_save")`.
- `src/lib/plan-handoff.ts` (`server-only`): `setSaveCookie(token: string)`: `(await cookies()).set(SAVE_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: SAVE_COOKIE_PATH, maxAge: SAVE_COOKIE_MAX_AGE_S })`. Write it with the constant (never the literal path string).
- `src/app/s/[code]/save-action.ts` (`"use server"`): `export async function startSave(code: string, _prev: SaveStartState, _fd: FormData): Promise<SaveStartState>` → `handleStartSave({ loadView: async (c) => { const s = await loadSessionView(c, { skipShare: false }); return s.view === "not_found" ? { view: "not_found", kind: "pair", callerId: null } : { view: s.view, kind: s.kind, callerId: s.caller?.id ?? null }; }, newCode: () => { const token = generateToken(); return { token, hash: hashToken(token) }; }, beginSave: beginPlanSave, setSaveCookie, log: logEvent }, code)`. No redirect here; the client navigates on `ok` (T07).

## Files
- Create: `src/lib/flows/plan-save.ts`, `src/lib/flows/plan-save.test.ts`, `src/lib/db/plan-save.ts`, `src/lib/plan-handoff.ts`, `src/app/s/[code]/save-action.ts`

## Steps
1. Write `plan-save.test.ts`; see it fail.
2. Implement the five files; `npx vitest run src/lib/flows/plan-save.test.ts src/app/accounts-separation.test.ts`; `npm run check`; `npm run build`.

## Tests
`src/lib/flows/plan-save.test.ts` (fake deps record calls; plain names):
- "the share screen creates a code and its cookie": view `share`, pair, caller `p1` → `{ kind: "ok" }`; `beginSave("p1", hash)` called once with the hash from `newCode`; `setSaveCookie(token)` called once, after `beginSave`.
- "done, places waiting and results also save": views `waiting`, `waiting_pool` (group), `results` (solo) → `ok`.
- "a visitor with only the link gets nothing": view `join`, `callerId` null → `not_allowed`; `newCode`, `beginSave`, `setSaveCookie` never called.
- "screens without the button refuse": `picks`, `waiting_picks`, `swipe`, `full`, `expired`, `not_found`, and `waiting_pool` with kind `solo` → `not_allowed`, no `beginSave`.
- "an invalid code refuses before loading": `code` = `"../x"` and `42` → `not_allowed`, `loadView` not called.
- "over the hourly limit: no cookie": `beginSave` returns `limited` → `{ kind: "limited" }`, `setSaveCookie` not called.
- "a storage failure logs one fixed name": `beginSave` throws `new Error("secret detail")` → `{ kind: "failed" }`, `log` called once with `"my_plans_save_failed"`, and no call argument anywhere contains the token or `"secret detail"`.
- "the cookie is only written after the code is stored": `setSaveCookie` throwing → `failed` and logged; with `beginSave` throwing, `setSaveCookie` is never called.

Source checks in the same file (`readFileSync`):
- `src/lib/plan-handoff.ts` contains `import "server-only"`, `httpOnly: true`, `path: SAVE_COOKIE_PATH`, `maxAge: SAVE_COOKIE_MAX_AGE_S`, and no `"/account"` literal.
- `src/app/s/[code]/save-action.ts` starts with `"use server"`, exports only `startSave`, calls `loadSessionView(`, and contains no `redirect(` and no `cookies(`.

The existing `src/app/accounts-separation.test.ts` must pass unchanged.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/plan-save.test.ts src/app/accounts-separation.test.ts` passes; `npm test` and `npm run build` pass
- [ ] One commit on the feature branch: `T06: Save start on the session side`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The button and its placement (T07); redeeming the code (T08, T09).

## Notes / blocked reason
