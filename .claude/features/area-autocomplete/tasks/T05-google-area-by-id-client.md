# T05: Google area-by-ID client

Feature: area-autocomplete
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T04 (both edit `src/lib/places/server.ts`)
Parallel group: D (with T06)
Covers: AT10, AT13, AT14 (client part)

## Goal
`lookupAreaById(placeId, options)` resolves a place ID to an `AreaCandidate` (`id`, `types`, `viewport`) with one Place Details call. `lookupAreaByIdWithEnv` in `server.ts` wires the key.

## Context to read first
- `CLAUDE.md` (Google Places API section)
- `src/lib/places/google.ts` (`timedFetch`, `failureForStatus`, the private `parseArea` viewport parser)
- `src/lib/places/details.ts` (`detailsUrl`, `getPlaceDetails`: copy its GET shape)
- `src/lib/places/details.test.ts`, `src/lib/places/google.test.ts` (test helpers)
- `src/lib/core/places.ts` (`PLACE_ID_RE`, `AreaCandidate`)
- T01 *Notes → Plan corrections* (mask or SKU corrections)

## Design (copied from plan.md)
- In `google.ts`, rename the private `parseArea(raw)` to an exported `parseAreaCandidate(raw: unknown): AreaCandidate | null`. Behaviour is unchanged, and `lookupArea` uses the new name. This also avoids confusion with core's `parseArea`.
- File `src/lib/places/area-by-id.ts`:
  ```ts
  export const AREA_ID_FIELD_MASK = "id,types,viewport";
  export function lookupAreaById(placeId: string, o: PlacesOptions): Promise<PlacesResult<AreaCandidate>>;
  ```
  - No key → `no_key`, zero fetches. `!PLACE_ID_RE.test(placeId)` → `invalid_response`, zero fetches.
  - One `GET detailsUrl(placeId)` via `timedFetch(url, init, o.timeoutMs ?? PLACES_TIMEOUT_MS, o.fetch)`; headers exactly `{ "X-Goog-Api-Key": key, "X-Goog-FieldMask": AREA_ID_FIELD_MASK }`, `redirect: "error"`, `cache: "no-store"`.
  - Body read fails → `network`. Non-2xx → `failureForStatus`. Bad JSON → `invalid_response`. `parseAreaCandidate(json)` null → `invalid_response`. Otherwise `{ ok: true, value }`.
  - Everything is in try/catch → `invalid_response`. It never logs.
- `server.ts`: `export function lookupAreaByIdWithEnv(placeId: string): Promise<PlacesResult<AreaCandidate>>`, wired like `lookupAreaWithEnv`.

## Files
- Create: `src/lib/places/area-by-id.ts`, `src/lib/places/area-by-id.test.ts`
- Modify: `src/lib/places/google.ts` (rename + export only), `src/lib/places/server.ts`

## Steps
1. Write the tests; see them fail.
2. Rename and export the parser in `google.ts`; run `npx vitest run src/lib/places/google.test.ts` (must stay green unchanged).
3. Implement `area-by-id.ts` and the wrapper.
4. `npm run check`, `npm test`.

## Tests
File `src/lib/places/area-by-id.test.ts`. Same stub and console-spy helpers; every test asserts no console calls.
- "no key → no_key, zero calls" (`undefined`, `""`).
- "AT13: malformed id → invalid_response, zero calls": `"../x"`, `"a b"`, `""`, `"x".repeat(301)`, `"ChIJ?x=1"`.
- "AT10: request contents": `lookupAreaById("ChIJkp1", …)` makes one call.
  - URL === `"https://places.googleapis.com/v1/places/ChIJkp1?languageCode=en"`, `method: "GET"`, `redirect: "error"`, `cache: "no-store"`.
  - Header keys sorted === `["X-Goog-Api-Key", "X-Goog-FieldMask"]`, and the mask === `"id,types,viewport"`.
- "AT10: parses a neighbourhood": `{ id: "ChIJkp1", types: ["sublocality_level_1", "sublocality", "political"], viewport: { low: { latitude: 18.53, longitude: 73.88 }, high: { latitude: 18.55, longitude: 73.91 } } }` → `{ ok: true, value: { id: "ChIJkp1", types: [...], viewport: { south: 18.53, west: 73.88, north: 18.55, east: 73.91 } } }`.
- "AT13: a restaurant parses with its types": `types: ["restaurant", "food", "point_of_interest", "establishment"]` → ok, types passed through (refusal happens in T07 via `classifyArea`).
- "no viewport → viewport null" (still ok; T07's `classifyArea` makes it `not_found`).
- "no id in body → invalid_response".
- "AT14: timeout → timeout" (fake timers, 3000 ms).
- "status mapping": 404 → `http_error`, 400 → `http_error`, 403 → `auth`, 429 quota → `quota`, 500 → `server_error`.
- "invalid JSON → invalid_response"; "network error → network".

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/places/` passes; `npm test` green
- [ ] One commit on the feature branch: `T05: Google area-by-ID client`
- [ ] This file's `Status:` is `done` (or `blocked` with the reason below)

## Out of scope
- Using it in `createSession` (T07). Any behaviour change to `lookupArea` or `searchText`.

## Notes / blocked reason

Done. `parseArea` in google.ts renamed to exported `parseAreaCandidate` (only the rename). No deviations. Wrapper `lookupAreaByIdWithEnv` added to server.ts after T04's.
