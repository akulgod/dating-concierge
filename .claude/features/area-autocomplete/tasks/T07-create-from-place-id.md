# T07: Create from a picked place ID

Feature: area-autocomplete
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T05 (and T02 for the log name)
Parallel group: E
Covers: AT10, AT13, AT14, AT15, AT29

## Goal
`createSession` accepts an optional `placeId` form field. If it's well-formed, the area is resolved from it with one Place Details call and today's area rules. Any lookup failure falls back to today's text lookup.

## Context to read first
- `CLAUDE.md` (Server Actions validate input with Zod; never log the area or IDs)
- `src/lib/flows/create-session.ts` and `src/lib/flows/create-session.test.ts` (extend both; keep every existing test passing unchanged)
- `src/app/actions.ts`
- `src/lib/core/place-search.ts` (`classifyArea`), `src/lib/core/places.ts` (`PLACE_ID_RE`)
- `src/lib/places/server.ts` (`lookupAreaByIdWithEnv`, T05)

## Design (copied from plan.md)
- `CreateSessionDeps` gains `resolveAreaById(placeId: string): Promise<PlacesResult<AreaCandidate>>`. The input type becomes `{ area: unknown; fromCode: unknown; placeId?: unknown }` (optional, so existing callers and tests compile).
- **"Swipe again" (`fromCode` present):** `placeId` is ignored (resolveAreaById never called).
- **Typed area:** today's validation runs first and is unchanged (`AreaFieldSchema`, `parseArea` → `area_empty` / `area_invalid`). Then:
  1. `id = z.string().regex(PLACE_ID_RE).safeParse(input.placeId)`. Not a success → step 3.
  2. `byId = await deps.resolveAreaById(id.data)` (exactly once):
     - `byId.ok`: `c = classifyArea(byId.value)`.
       - `too_precise` → `log("area_too_precise")`; return `{ ok: false, error: "area_too_precise" }`.
       - `not_found` → `log("area_unresolved")`; return `{ ok: false, error: "area_not_found" }`.
       - `ok` → `area = { text: p.area, placeId: c.placeId, bounds: c.bounds, boundsAt: now }`; **skip step 3**.
     - `!byId.ok`: if `byId.reason !== "no_key"`, `log("area_id_lookup_failed")`. Continue to step 3.
  3. Today's text path, unchanged.
- `area.text` is always `p.area` (the trimmed field text, R13).
- `src/app/actions.ts`: add `resolveAreaById: lookupAreaByIdWithEnv` to the deps and `placeId: formData.get("placeId")` to the input. The doc comment mentions area-autocomplete R10/R11. `ERROR_COPY` is unchanged.

## Files
- Modify: `src/lib/flows/create-session.ts`, `src/lib/flows/create-session.test.ts`, `src/app/actions.ts`

## Steps
1. Add `resolveAreaById: vi.fn(async () => ({ ok: false as const, reason: "no_key" as const }))` to the test `setup()` defaults, so existing tests keep their behaviour. Add the tests below; see them fail.
2. Implement in the flow, then wire `actions.ts`.
3. `npm run check`, `npm test`.

## Tests
In `src/lib/flows/create-session.test.ts`, new `describe("picked place ID")`. The existing afterEach already fails on any log line containing `Koregaon`, `ChIJ` or `Error`. `runId = (d, area, placeId) => handleCreateSession(d, { area, fromCode: null, placeId })`.
- "AT10: a picked ID resolves once and skips the text lookup":
  - `resolveAreaById` returns `okArea`; `runId(d, "Koregaon Park, Pune, Maharashtra, India", "ChIJkp")`.
  - Result `ok: true`; `resolveAreaById` called once with `"ChIJkp"`; `resolveArea` not called.
  - `insertSession` called with `area: { text: "Koregaon Park, Pune, Maharashtra, India", placeId: "ChIJkp", bounds: B, boundsAt: NOW }`.
- "AT29: stored text is the trimmed field text": area `"  Koregaon Park, Pune "` with a valid ID → `insertSession` area.text === `"Koregaon Park, Pune"`.
- "AT13: a restaurant ID is refused":
  - `resolveAreaById` returns `areaWith(["restaurant", "food", "point_of_interest", "establishment"])`.
  - Result `{ ok: false, error: "area_too_precise" }`; `resolveArea` and `insertSession` not called; log `["area_too_precise"]`.
- "R10: an ID with no viewport is refused as not found": value with `viewport: null` and locality types → `{ ok: false, error: "area_not_found" }`, no text lookup, log `["area_unresolved"]`.
- "AT13: a malformed ID is ignored":
  - for each of `"../x"`, `"a b"`, `""`, `"x".repeat(301)`, `42`, `new Blob(["x"])`, `null`, `undefined`: `resolveAreaById` is not called, `resolveArea` is called once with the trimmed area, and the result is `ok: true`.
- "AT14: ID timeout → text area":
  - `resolveAreaById` returns `{ ok: false, reason: "timeout" }`, `resolveArea` returns `okArea` with id `"ChIJtext"`.
  - Result ok, `insertSession` area placeId `"ChIJtext"`, log includes `"area_id_lookup_failed"`.
- "AT14: both fail → curated":
  - `resolveAreaById` → `server_error`; `resolveArea` → `{ ok: false, reason: "timeout" }`.
  - Result ok, `insertSession` called with `area: null`, log `["area_id_lookup_failed", "area_lookup_failed"]`.
- "AT16: no key on both → curated, no ID-failure log": both `no_key` → `area: null`, log `["places_fallback:no_key"]`.
- "AT12: no placeId → text path": `runId(d, "Koregaon Park", undefined)` → `resolveAreaById` not called.
- "R12: text is validated before the ID": `runId(d, "P", "ChIJkp")` → `area_invalid`; `runId(d, "a@b.com", "ChIJkp")` → `area_invalid`; `runId(d, "", "ChIJkp")` → `area_empty`. In each case `resolveAreaById` is not called.
- "AT15: two characters, no ID": `runId(d, "Pu", undefined)` → text path called with `"Pu"`.
- "Swipe again ignores placeId": `handleCreateSession(d, { area: null, fromCode: "AbcdEfgh1234", placeId: "ChIJkp" })` with a stored area → `resolveAreaById` not called.

Existing tests in this file stay unchanged and green (AT15's 1-char and 61-char cases are the existing "AT2: invalid" test).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/create-session.test.ts` passes; `npm test` green
- [ ] One commit on the feature branch: `T07: Create from a picked place ID`
- [ ] This file's `Status:` is `done` (or `blocked` with the reason below)

## Out of scope
- The hidden `placeId` input on the form (T09). Any change to error copy or the Swipe-again path.

## Notes / blocked reason
No deviations. Typed-path text lookup is wrapped in `if (!resolvedById)`; only the three listed files changed.
