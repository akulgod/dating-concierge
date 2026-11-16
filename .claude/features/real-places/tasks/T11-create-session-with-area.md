# T11: Create session with an area, and Swipe again (server)

Feature: real-places
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02 (columns), T04 (`classifyArea`), T07 (`lookupAreaWithEnv`, log events)
Parallel group: D (with T05, T09, T14; disjoint files)
Covers: AT1–AT6, AT40, AT41, AT48 (create parts); R1–R5, R32, R33, R40

## Goal
`createSession` validates the typed area, resolves it once with Google, and creates a places session: with a stored area and a pending pool, or with no area when the lookup fails or there's no key. Invalid, unknown or too-precise areas create nothing and return the spec's inline error. "Swipe again" / "Start a new one" (a `fromCode` field posted from a results page) copies the old session's area without a lookup.

## Context to read first
- `CLAUDE.md` (Server Actions; cookies only in actions; `redirect()` outside try/catch; never `console.error(err)`)
- `.claude/features/real-places/spec.md`: R1–R5, R32, R33, *Proposed copy → Area errors*, AT1–AT6, AT40
- `.claude/features/real-places/plan.md` → *Flows → create-session.ts*, *Data layer* (`db/create-session.ts`), *Actions and routes → createSession*
- `src/app/actions.ts`, `src/lib/db/create-session.ts`, `src/lib/participant.ts`, `src/lib/session-view.ts`, `src/lib/core/code.ts`
- `src/lib/core/text-checks.ts` (T03 `parseArea`), `src/lib/core/place-search.ts` (T04 `classifyArea`), `src/lib/places/server.ts` (T07), `src/lib/core/log-event.ts` (T07 names)

## Design (copied from plan.md)
**`src/lib/flows/create-session.ts`**
```ts
export type AreaToStore = { text: string; placeId: string; bounds: Bounds };
export type CreateSessionDeps = {
  resolveArea(text: string): Promise<PlacesResult<AreaCandidate | null>>;
  loadResultsSession(code: string): Promise<{ sessionId: string } | null>;
  getAreaForCopy(sessionId: string): Promise<AreaToStore | null>;
  generateCode(): string;
  insertSession(row: { code: string; area: AreaToStore | null }): Promise<{ id: string } | "code_taken">;
  insertCreator(sessionId: string, tokenHash: string): Promise<void>;
  deleteSession(sessionId: string): Promise<void>;
  newToken(): { token: string; tokenHash: string };
  log(event: LogEvent): void;
};
export type CreateError = "area_empty" | "area_invalid" | "area_not_found" | "area_too_precise" | "failed";
export type CreateOutcome = { ok: true; sessionId: string; code: string; token: string } | { ok: false; error: CreateError };
export async function handleCreateSession(deps: CreateSessionDeps, input: { area: unknown; fromCode: unknown }): Promise<CreateOutcome>;
```
Steps:
1. **Swipe again (R32):** if `input.fromCode` is neither null nor undefined:
   - it must be a string passing `isValidCode`, else `failed`;
   - `old = await loadResultsSession(fromCode)`; null → `failed`;
   - `area = await getAreaForCopy(old.sessionId)` (null = the old session had no area → a new session with no area, A6);
   - **no `resolveArea` call.** Go to step 3.
2. **Typed area:** `p = parseArea(input.area)`; `empty` → `{ ok: false, error: "area_empty" }`; `invalid` → `area_invalid` (no Google call). `r = await resolveArea(p.area)`:
   - not ok → `log(r.reason === "no_key" ? "places_fallback:no_key" : "area_lookup_failed")`, `area = null` (R4, no retry);
   - ok → `c = classifyArea(r.value)`: `not_found` → `log("area_unresolved")`, return `area_not_found`; `too_precise` → `log("area_too_precise")`, return `area_too_precise`; `ok` → `area = { text: p.area, placeId: c.placeId, bounds: c.bounds }`.
3. **Insert** (as today's action; `session_create_failed` is a fixed `logEvent` name added by the user's decision of 2026-11-16 and replaces today's `console.error(err)`): up to 3 attempts of `generateCode()` + `insertSession({ code, area })` until it isn't `"code_taken"`, else `log("session_create_failed")` → `failed`. Then `{ token, tokenHash } = newToken()`; `insertCreator(id, tokenHash)`; if that throws, `await deleteSession(id)` and fail. Steps 1–3 are wrapped in try/catch: any throw → `log("session_create_failed")` → `failed`. The error is never read or logged.
4. Ok → `{ ok: true, sessionId, code, token }`.

**`src/lib/db/create-session.ts`**:
- `insertSession({ code, area })` inserts `{ code, chip_set: "places" }`, plus, when `area` is set, `area_text`, `area_place_id`, `area_south`, `area_west`, `area_north`, `area_east` and `pool_status: "pending"`. It returns `"code_taken"` on the `sessions_code_key` violation as today; any other error → `throw new Error("insertSession failed")` (never the PostgrestError: its details could quote the area).
- `getAreaForCopy(sessionId): Promise<AreaToStore | null>`: selects `area_text, area_place_id, area_south, area_west, area_north, area_east`; null unless all six are non-null; throws a fixed error.
- `deleteSession`: drop the `console.error` (silent best effort; the flow logs).
- `insertCreator`: unchanged, but throw a fixed `new Error("insertCreator failed")`.

**`src/app/actions.ts`** (`createSession(_prev, formData)`):
- Calls `handleCreateSession(deps, { area: formData.get("area"), fromCode: formData.get("fromCode") })`. Deps:
  - `resolveArea: lookupAreaWithEnv`;
  - `loadResultsSession: async (c) => { const s = await loadSessionView(c, { skipShare: true }); return s.view === "results" ? { sessionId: s.session.id } : null; }`;
  - `getAreaForCopy`, `generateCode`, `insertSession`, `insertCreator`, `deleteSession`;
  - `newToken: newParticipantToken`, `log: logEvent`.
- Ok → `await setParticipantCookie({ id: sessionId, code }, token)` inside try/catch (failure → `logEvent("session_create_failed")` and the `failed` copy), then `redirect(\`/s/${code}\`)` **outside** try/catch.
- Error copy (non-exported constants in this file):

  | error | copy |
  |---|---|
  | `area_empty` | "Add a city or neighbourhood." |
  | `area_invalid` | "Try a city or neighbourhood (2 to 60 letters)." |
  | `area_not_found` | "We couldn't find that place. Try a city or neighbourhood." |
  | `area_too_precise` | "That looks like an exact address. Try a neighbourhood or city." |
  | `failed` | "Something went wrong. Try again?" |
- Remove both `console.error` calls. `CreateState` stays `{ error: string | null }`. Update the doc comment.
- `loadResultsSession` works because the results page's form posts to `/s/<old code>`, so the old session's cookie (path `/s/<code>`) is sent. The form's hidden `fromCode` input comes in T18. Until T15/T18 land, the landing page and Swipe again can't create sessions (expected, see plan *Build preconditions* 3).

## Files
- Create: `src/lib/flows/create-session.ts`, `src/lib/flows/create-session.test.ts`
- Modify: `src/lib/db/create-session.ts`, `src/app/actions.ts`

## Steps
1. Write the tests; see them fail.
2. Implement the flow, the db changes and the action.
3. `npx vitest run src/lib/flows/create-session.test.ts`, `npm test`, `npm run check`, `npm run build`.

## Tests
`src/lib/flows/create-session.test.ts`. Fakes record calls, with console spies. `B` = bounds. `okArea` = `{ ok: true, value: { id: "ChIJkp", types: ["sublocality_level_1","sublocality","political"], viewport: B } }`.
- "AT1: empty": `area: ""`, `"   "` and `null` → `area_empty`; zero `resolveArea` and zero `insertSession` calls.
- "AT2: invalid":
  - 61 chars, `"P"`, `"a@b.com"`, `"http://x"`, `"www.x.in"`, `"call 9876543210"` and `"Pu\u0000ne"` → `area_invalid`, zero `resolveArea` and zero `insertSession` calls;
  - exactly 60 chars and `"Go"` → `resolveArea` called once with that text.
- "AT3: resolved": `"  Koregaon Park, Pune "` with `okArea` → ok; `insertSession` got `{ code, area: { text: "Koregaon Park, Pune", placeId: "ChIJkp", bounds: B } }`; `insertCreator` called with the token hash; no log line.
- "AT4: too precise": each of `["street_address"]`, `["route"]`, `["premise"]`, `["establishment","point_of_interest"]` and `["postal_code"]` → `area_too_precise`, no insert, log `area_too_precise`.
- "AT5: not found": `{ ok: true, value: null }` → `area_not_found`, no insert, log `area_unresolved`.
- "AT6: lookup failed":
  - for each of `timeout`, `quota`, `auth`, `server_error` and `invalid_response` → ok; `insertSession` got `area: null`; the only log line is `[preferences] area_lookup_failed`;
  - `no_key` → ok, `area: null`, the only log line is `[preferences] places_fallback:no_key`;
  - `resolveArea` is called exactly once (no retry).
- "AT40: Swipe again copies the area":
  - `fromCode: "AbcdEfgh12"`, `loadResultsSession` → `{ sessionId: "old" }`, `getAreaForCopy` → an area → `insertSession` got that area;
  - zero `resolveArea` calls, even if `area` is also present in the input.
- "AT40: Swipe again with no area": `getAreaForCopy` → null → `area: null`, zero `resolveArea` calls.
- "Swipe again refused": `fromCode` not on results (`loadResultsSession` → null) → `failed`, no insert; `fromCode: "x"` (invalid code) → `failed`, and `loadResultsSession` is never called.
- "code collisions": `insertSession` returns `"code_taken"` twice, then an id → ok after 3 calls; three times → `failed`, log `session_create_failed`.
- "creator insert fails": `insertCreator` throws → `deleteSession(id)` called, `failed`, log `session_create_failed`.
- "AT41: no data in logs": `insertSession` throws `new Error("Koregaon Park, Pune")` → `failed`; across all tests, no console output contains `Koregaon`, `ChIJ` or `Error`, and every logged string matches `/^\[preferences\] [a-z_:]+$/`.
- "AT48: one lookup per create": across a successful create, `resolveArea` is called exactly once.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/create-session.test.ts` passes, and `npm test` passes
- [ ] `npm run build` passes
- [ ] `grep -n "console\." src/app/actions.ts src/lib/db/create-session.ts src/lib/flows/create-session.ts` → nothing
- [ ] One commit on the feature branch: `T11: create session with an area, and Swipe again (server)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The landing form and the `TextInput` (T15), and the hidden `fromCode` input on results (T18).
- Anything about pools after create (T10, T12, T13).

## Notes / blocked reason
