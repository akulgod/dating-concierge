# T11: Create session with an area, and Swipe again (server)

Feature: real-places
Status: done
Model: sonnet
Depends on: T02 (columns), T04 (`classifyArea`, `canCopyBounds`), T07 (`lookupAreaWithEnv`, log events)
Parallel group: D (with T05, T07b, T09; disjoint files)
Covers: AT1–AT6, AT40, AT41, AT48 (create parts), AT57; R1–R5, R32, R33, R40, R48

## Goal
`createSession` validates the typed area, resolves it once with Google, and creates a places session: with a stored area (text, place ID, bounds and the time Google returned them) and a pending pool, or with no area when the lookup fails or there's no key. Invalid, unknown or too-precise areas create nothing and return the spec's inline error. "Swipe again" / "Start a new one" (a `fromCode` field posted from a results page) copies the old session's area when its bounds are at most 20 days old, and otherwise re-resolves the stored text once.

## Context to read first
- `CLAUDE.md` (Server Actions; cookies only in actions; `redirect()` outside try/catch; never `console.error(err)`)
- `.claude/features/real-places/spec.md`: R1–R5, R32, R33, R48, A6, A13, *Proposed copy → Area errors*, AT1–AT6, AT40, AT57
- `.claude/features/real-places/plan.md` → *Flows → create-session.ts*, *Data layer* (`db/create-session.ts`), *Actions and routes → createSession*
- `src/app/actions.ts`, `src/lib/db/create-session.ts`, `src/lib/participant.ts`, `src/lib/session-view.ts`, `src/lib/core/code.ts`
- `src/lib/core/text-checks.ts` (T03), `src/lib/core/place-search.ts` (T04), `src/lib/places/server.ts` (T07), `src/lib/core/log-event.ts` (T07)

## Design (copied from plan.md)
**`src/lib/flows/create-session.ts`**
```ts
export type AreaToStore = { text: string; placeId: string; bounds: Bounds; boundsAt: Date };
export type StoredArea = { text: string; placeId: string; bounds: Bounds | null; boundsAt: Date | null };
export type CreateSessionDeps = {
  resolveArea(text: string): Promise<PlacesResult<AreaCandidate | null>>;
  loadResultsSession(code: string): Promise<{ sessionId: string } | null>;
  getAreaForCopy(sessionId: string): Promise<StoredArea | null>;
  now(): Date;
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
Steps (one `now = deps.now()` per call):
1. **Swipe again (R32, R48):** if `input.fromCode` is neither null nor undefined:
   - it must be a string passing `isValidCode`, else `failed`; `old = await loadResultsSession(fromCode)`; null → `failed`;
   - `stored = await getAreaForCopy(old.sessionId)`; null → `area = null` (A6);
   - `stored.bounds && canCopyBounds(stored.boundsAt, now)` → `area = { text, placeId, bounds, boundsAt }` copied unchanged, **no `resolveArea` call**;
   - otherwise **one** `r = resolveArea(stored.text)`: not ok → `log(r.reason === "no_key" ? "places_fallback:no_key" : "area_lookup_failed")`, `area = null`; ok → `c = classifyArea(r.value)`: `not_found` → `log("area_unresolved")`, `area = null`; `too_precise` → `log("area_too_precise")`, `area = null`; `ok` → `area = { text: stored.text, placeId: c.placeId, bounds: c.bounds, boundsAt: now }`. **No error is ever returned on this path**; go to step 3.
2. **Typed area:** `p = parseArea(input.area)`; `empty` → `area_empty`; `invalid` → `area_invalid` (no Google call). `r = await resolveArea(p.area)`:
   - not ok → `log(no_key ? "places_fallback:no_key" : "area_lookup_failed")`, `area = null` (R4, no retry);
   - ok → `classifyArea(r.value)`: `not_found` → `log("area_unresolved")`, return `area_not_found`; `too_precise` → `log("area_too_precise")`, return `area_too_precise`; `ok` → `area = { text: p.area, placeId, bounds, boundsAt: now }`.
3. **Insert:** up to 3 attempts of `generateCode()` + `insertSession({ code, area })` until not `"code_taken"`, else `log("session_create_failed")` → `failed`. Then `newToken()`, `insertCreator(id, tokenHash)`; a throw → `await deleteSession(id)` and fail. Steps 1–3 are in try/catch: any throw → `log("session_create_failed")` → `failed`; the error is never read or logged.
4. Ok → `{ ok: true, sessionId, code, token }`.

**`src/lib/db/create-session.ts`**:
- `insertSession({ code, area })` inserts `{ code, chip_set: "places" }`, plus with an area: `area_text`, `area_place_id`, `area_south`, `area_west`, `area_north`, `area_east`, `area_bounds_at: area.boundsAt.toISOString()` and `pool_status: "pending"`. `"code_taken"` on the `sessions_code_key` violation as today; any other error → `throw new Error("insertSession failed")`.
- `getAreaForCopy(sessionId): Promise<StoredArea | null>`: selects `area_text, area_place_id, area_south, area_west, area_north, area_east, area_bounds_at`; null unless text and place ID are set; `bounds` and `boundsAt` null unless all five bound columns are set; fixed error on failure.
- `deleteSession`: drop the `console.error` (silent best effort). `insertCreator`: throw `new Error("insertCreator failed")`.

**`src/app/actions.ts`** (`createSession(_prev, formData)`):
- `handleCreateSession(deps, { area: formData.get("area"), fromCode: formData.get("fromCode") })` with `resolveArea: lookupAreaWithEnv`, `loadResultsSession: async (c) => { const s = await loadSessionView(c, { skipShare: true }); return s.view === "results" ? { sessionId: s.session.id } : null; }`, `getAreaForCopy`, `now: () => new Date()`, `generateCode`, `insertSession`, `insertCreator`, `deleteSession`, `newToken: newParticipantToken`, `log: logEvent`.
- Ok → `await setParticipantCookie({ id: sessionId, code }, token)` in try/catch (failure → `logEvent("session_create_failed")`, the `failed` copy), then `redirect(\`/s/${code}\`)` **outside** try/catch.
- Error copy (non-exported constants):

  | error | copy |
  |---|---|
  | `area_empty` | "Add a city or neighbourhood." |
  | `area_invalid` | "Try a city or neighbourhood (2 to 60 letters)." |
  | `area_not_found` | "We couldn't find that place. Try a city or neighbourhood." |
  | `area_too_precise` | "That looks like an exact address. Try a neighbourhood or city." |
  | `failed` | "Something went wrong. Try again?" |
- Remove both `console.error` calls. `CreateState` stays `{ error: string | null }`.
- `loadResultsSession` works because the results form posts to `/s/<old code>`, so the old cookie is sent. The hidden `fromCode` input comes in T15/T18; until then the landing page and Swipe again can't create sessions (plan *Build preconditions* 4).

## Files
- Create: `src/lib/flows/create-session.ts`, `src/lib/flows/create-session.test.ts`
- Modify: `src/lib/db/create-session.ts`, `src/app/actions.ts`

## Steps
1. Write the tests; see them fail.
2. Implement the flow, the db changes and the action.
3. `npx vitest run src/lib/flows/create-session.test.ts`, `npm test`, `npm run check`, `npm run build`.

## Tests
`src/lib/flows/create-session.test.ts`. Fakes record calls; console spies. `B` = bounds. `NOW = new Date("2026-11-16T12:00:00Z")`; `now: () => NOW`. `okArea = { ok: true, value: { id: "ChIJkp", types: ["sublocality_level_1","sublocality","political"], viewport: B } }`. `DAY = 86_400_000`.
- "AT1: empty": `""`, `"   "`, `null` → `area_empty`; zero `resolveArea`, zero `insertSession`.
- "AT2: invalid": 61 chars, `"P"`, `"a@b.com"`, `"http://x"`, `"www.x.in"`, `"call 9876543210"`, `"Pu\u0000ne"` → `area_invalid`, zero calls; exactly 60 chars and `"Go"` → `resolveArea` once with that text.
- "AT3: resolved": `"  Koregaon Park, Pune "` with `okArea` → ok; `insertSession` got `{ code, area: { text: "Koregaon Park, Pune", placeId: "ChIJkp", bounds: B, boundsAt: NOW } }`; `insertCreator` with the hash; no log line.
- "AT4: too precise": `["street_address"]`, `["route"]`, `["premise"]`, `["establishment","point_of_interest"]`, `["postal_code"]` → `area_too_precise`, no insert, log `area_too_precise`.
- "AT5: not found": `{ ok: true, value: null }` → `area_not_found`, no insert, log `area_unresolved`.
- "AT6: lookup failed": each of `timeout`, `quota`, `auth`, `server_error`, `invalid_response` → ok, `area: null`, only log `[preferences] area_lookup_failed`; `no_key` → ok, `area: null`, only log `[preferences] places_fallback:no_key`; `resolveArea` exactly once.
- "AT40: Swipe again copies a fresh area": `fromCode: "AbcdEfgh12"`, `loadResultsSession` → `{ sessionId: "old" }`, `getAreaForCopy` → `{ text, placeId: "ChIJold", bounds: B, boundsAt: NOW - 2 days }` → `insertSession` got exactly that area (same `boundsAt`); zero `resolveArea` calls, even with `area` also in the input.
- "AT57: exactly 20 days → copied": `boundsAt = NOW - 20 * DAY` → copied unchanged, zero `resolveArea`.
- "AT57: 20 days and 1 minute → one re-lookup": `boundsAt = NOW - 20 * DAY - 60_000` → `resolveArea` exactly once with the stored text; with `okArea` the new area is `{ text: stored text, placeId: "ChIJkp", bounds: B, boundsAt: NOW }`.
- "AT57: bounds already erased → one re-lookup": `bounds: null, boundsAt: null` → `resolveArea` once.
- "AT57: re-lookup fails → no area, no error": for `{ ok: false, reason: "timeout" }`, `{ ok: true, value: null }` and a too-precise result → outcome ok, `insertSession` got `area: null`, logs `area_lookup_failed` / `area_unresolved` / `area_too_precise` respectively; never an `area_*` error.
- "AT40: Swipe again with no area": `getAreaForCopy` → null → `area: null`, zero `resolveArea`.
- "Swipe again refused": `loadResultsSession` → null → `failed`, no insert; `fromCode: "x"` → `failed`, `loadResultsSession` never called.
- "code collisions": `"code_taken"` twice then an id → ok after 3 calls; three times → `failed`, log `session_create_failed`.
- "creator insert fails": `insertCreator` throws → `deleteSession(id)`, `failed`, log `session_create_failed`.
- "AT41: no data in logs": `insertSession` throws `new Error("Koregaon Park, Pune")` → `failed`; across all tests no console output contains `Koregaon`, `ChIJ` or `Error`, and every logged string matches `/^\[preferences\] [a-z_:]+$/`.
- "AT48: one lookup per create": a successful create calls `resolveArea` exactly once; a Swipe again with fresh bounds calls it zero times.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/create-session.test.ts` passes, and `npm test` passes
- [ ] `npm run build` passes
- [ ] `grep -n "console\." src/app/actions.ts src/lib/db/create-session.ts src/lib/flows/create-session.ts` → nothing
- [ ] One commit on the feature branch: `T11: create session with an area, and Swipe again (server)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The landing form and `TextInput` (T15); the hidden `fromCode` on results (T18). Anything about pools after create (T10, T12, T13).

## Notes / blocked reason
- Missing `area` (null from `formData.get`) is mapped to empty in the flow (`input.area ?? ""`), because `parseArea(null)` returns `invalid` but AT1 wants `area_empty`.
- `fromCode` is validated with a Zod `string().refine(isValidCode)` in the flow; `parseArea` covers the area.
- `deleteSession` is now silent best effort; db errors are thrown as fixed `Error` messages.
- Until T15/T18 post `area`/`fromCode`, the landing form creates sessions with `area_empty`.
