# T07: Google Places client and new log events

Feature: real-places
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T03 (types `RawPlace`, `AreaCandidate`, `TextSearchRequest`, `Bounds`)
Parallel group: C (with T04, T08; disjoint files)
Covers: AT6 (no key → no call), AT21 (request contents), AT27 (status mapping), AT34 (photo client part), AT37 (no Details), AT41 (client never logs), AT46, AT47 (key confinement), AT48 (no Details); R16, R26, R33, R39, R40

## Goal
A dependency-injected Google Places (New) client for the area lookup, Text Search and photo media, mirroring `src/lib/llm/interpret.ts`. A `server-only` wrapper is the only reader of `GOOGLE_PLACES_API_KEY`. Add every new fixed `logEvent` name the feature uses, the `.env.example` entry, and a source-scan privacy test.

## Context to read first
- `CLAUDE.md` (OpenAI API section: the pattern to mirror; Next 16 gotchas: `server-only`, never log errors)
- `.claude/features/real-places/spec.md`: R4, R16, R23, R26, R27, R33, R39, R40
- `.claude/features/real-places/plan.md` → *Integrations' pure parts* (Google client, server wrapper)
- `.claude/features/real-places/tasks/T01-verify-google-terms.md` → *Notes → Plan corrections* (field names, enum strings, URL, headers, 429 body). **Apply them.**
- `src/lib/llm/interpret.ts` (abort/timeout pattern, never throws), `src/lib/llm/server.ts`, `src/lib/llm/interpret.test.ts` (stub `fetch` helper, console spies)
- `src/lib/core/log-event.ts`, `.env.example`

## Design (copied from plan.md)
**`src/lib/core/log-event.ts`**: add
```ts
export type PlacesFailure = "no_key" | "timeout" | "network" | "rate_limit" | "quota" | "auth"
  | "server_error" | "http_error" | "invalid_response";
export type PlacesFallbackReason = PlacesFailure | "too_few" | "stuck";
// LogEvent gains:
//   `places_fallback:${PlacesFallbackReason}` | "area_unresolved" | "area_too_precise" | "area_lookup_failed"
//   | "places_photo_failed" | "places_rank_fallback" | "places_build_failed" | "session_create_failed"
```
Update its header comment to also name real-places (never log area, free text, query, Google bodies, place names or photo references). `places_build_failed` and `session_create_failed` go beyond R33's list by the user's decision of 2026-11-16 (spec *Amendments*): `places_build_failed` = an unexpected exception in the pool build or its scheduling; `session_create_failed` = any failure in `createSession`, replacing its `console.error(err)`.

**`src/lib/places/google.ts`** (no `server-only`; key and fetch injected):
```ts
export const PLACES_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";
export const PLACES_TIMEOUT_MS = 3000;
export const PHOTO_TIMEOUT_MS = 4000;
export const PHOTO_MAX_BYTES = 5_000_000;
export const AREA_FIELD_MASK = "places.id,places.types,places.viewport";
export const SEARCH_FIELD_MASK = "places.id,places.displayName,places.types,places.location,places.businessStatus,"
  + "places.rating,places.userRatingCount,places.priceLevel,places.priceRange,places.photos,places.addressComponents";
export type PlacesOptions = { apiKey: string | undefined; fetch: typeof fetch; timeoutMs?: number };
export type PlacesResult<T> = { ok: true; value: T } | { ok: false; reason: PlacesFailure };
export function buildAreaBody(text: string): Record<string, unknown>;   // { textQuery: text, pageSize: 1, languageCode: "en" }
export function buildSearchBody(req: TextSearchRequest): Record<string, unknown>;
// { textQuery, pageSize: 20, languageCode: "en",
//   locationRestriction: { rectangle: { low: { latitude: south, longitude: west }, high: { latitude: north, longitude: east } } },
//   ...(includedType ? { includedType, strictTypeFiltering: true } : {}) }
export async function lookupArea(text: string, o: PlacesOptions): Promise<PlacesResult<AreaCandidate | null>>;
export async function searchText(req: TextSearchRequest, o: PlacesOptions): Promise<PlacesResult<RawPlace[]>>;
export async function fetchPhoto(photoName: string, maxWidthPx: number, o: PlacesOptions):
  Promise<{ ok: true; contentType: string; body: ArrayBuffer } | { ok: false; reason: PlacesFailure }>;
```
- **No key** (`!apiKey`) → `{ ok: false, reason: "no_key" }` and `fetch` is never called.
- **One attempt.** Abort after `timeoutMs ?? PLACES_TIMEOUT_MS` (photos: `PHOTO_TIMEOUT_MS`) with an `AbortController`. No retry. **Never throws, never logs**, and never puts a body, key or input text into a returned value or error.
- **POST** (`lookupArea`, `searchText`): `method: "POST"`, headers **exactly** `{ "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": mask }`, `body: JSON.stringify(build…Body(...))`, `cache: "no-store"`, `signal`.
- **Photo:**
  - If `photoName` doesn't match `/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/` → `invalid_response` with no fetch.
  - Otherwise GET `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=${maxWidthPx}` with headers exactly `{ "X-Goog-Api-Key": key }`, `redirect: "follow"`, `cache: "no-store"`, `signal`.
  - OK only when status 200, `content-type` starts with one of `image/jpeg`, `image/png`, `image/webp`, `image/gif`, and the body is ≤ `PHOTO_MAX_BYTES` (check `content-length` first when present, then the actual size); otherwise `invalid_response`.
- **Status mapping** (shared helper):
  - fetch rejects → `timeout` if our timer aborted, else `network`;
  - 429 → `quota` if the body text matches `/quota/i`, else `rate_limit`;
  - 401/403 → `auth`;
  - ≥ 500 → `server_error`;
  - other non-2xx → `http_error`;
  - unparsable JSON or schema mismatch → `invalid_response`.
- **Parsing** (Zod, tolerant per field):
  - A missing `places` → `[]` (Google sends `{}` for no results). `places` present but not an array → `invalid_response`. A place without a string `id` is dropped.
  - `name = displayName?.text ?? null`; `types ?? []`.
  - `location = { lat: location.latitude, lng: location.longitude }` when both are finite numbers, else null.
  - `businessStatus ?? null`; `rating` (number) ?? null; `ratingCount = userRatingCount ?? null`.
  - `priceLevel`: `PRICE_LEVEL_INEXPENSIVE`→1, `PRICE_LEVEL_MODERATE`→2, `PRICE_LEVEL_EXPENSIVE`→3, `PRICE_LEVEL_VERY_EXPENSIVE`→4, anything else → null.
  - `priceCurrency = priceRange?.startPrice?.currencyCode ?? null`.
  - `shortArea` = the `longText` of the first `addressComponents` entry whose `types` include `neighborhood`; else `sublocality_level_1`; else `sublocality`; else `locality`; else null.
  - `photo` = `photos?.[0]` → `{ name, authorName: authorAttributions?.[0]?.displayName ?? null, authorUri: authorAttributions?.[0]?.uri ?? null }`, or null when there's no photo with a string `name`.
  - Area (`lookupArea`): the first place → `{ id, types ?? [], viewport }`, where `viewport = { south: low.latitude, west: low.longitude, north: high.latitude, east: high.longitude }` if all four are finite, else null. No places → `{ ok: true, value: null }`.
- No Place Details, Autocomplete or Nearby call exists in this module.

**`src/lib/places/server.ts`** (`import "server-only"`; the **only** file that reads `process.env.GOOGLE_PLACES_API_KEY`):
```ts
export function hasPlacesKey(): boolean;
export function lookupAreaWithEnv(text: string): Promise<PlacesResult<AreaCandidate | null>>;
export function searchTextWithEnv(req: TextSearchRequest): Promise<PlacesResult<RawPlace[]>>;
export function fetchPhotoWithEnv(photoName: string, maxWidthPx: number): ReturnType<typeof fetchPhoto>;
```
Comment at the top: server-only, never `NEXT_PUBLIC_`, not set in CI or cloud sessions (everything then falls back, R39).

**`.env.example`**: add after `LLM_CALL_LOG=`:
```
# Server only. Google Places API (New) key for real places (.claude/features/real-places). Optional:
# when empty, every new session is curated (no area) and no Google call is made. Set in Vercel
# (Production and Preview) and your local .env.local only; never in CI, claude.ai/code environment
# variables or NEXT_PUBLIC_*. Spend is capped by the daily quotas set in Google Cloud.
GOOGLE_PLACES_API_KEY=
```

**`src/app/places-privacy.test.ts`** (new source scan; T12, T14 and T17 add to it later):
- `GOOGLE_PLACES_API_KEY` appears in exactly one file under `src/` (`src/lib/places/server.ts`), besides this test.
- No file under `src/` contains `NEXT_PUBLIC_GOOGLE`.
- No non-test file under `src/app/` contains `googleapis.com`, `googleusercontent.com` or `gstatic.com`.
- No file under `src/` contains `navigator.geolocation` or `getCurrentPosition` (R7).
- `src/lib/places/google.ts` contains no `console.` and no `logEvent`.
- The only Google URLs in `src/lib/places/google.ts` are `places:searchText` and the photo `/media` path (no `places/{id}` details GET, no `:autocomplete`, no `:searchNearby`).

## Files
- Create: `src/lib/places/google.ts`, `src/lib/places/google.test.ts`, `src/lib/places/server.ts`
- Create: `src/app/places-privacy.test.ts`
- Modify: `src/lib/core/log-event.ts`, `.env.example`

## Steps
1. Write the tests; see them fail.
2. Implement `google.ts`, `server.ts`, the log events and `.env.example`.
3. `npx vitest run src/lib/places src/app/places-privacy.test.ts`, `npm test`, `npm run check`.

## Tests
`src/lib/places/google.test.ts`, using a stub `fetch` (copy the `stub()` helper and console spies from `interpret.test.ts`). `B = { south: 18.53, west: 73.88, north: 18.55, east: 73.91 }`.
- "AT6/AT46: no key → no_key, zero calls" for all three functions (`apiKey: undefined` and `""`).
- "AT21: search request contents":
  - `searchText({ textQuery: "ramen", includedType: null, bounds: B }, …)` → exactly one call, URL `PLACES_SEARCH_URL`, method POST;
  - headers deep-equal the three expected headers;
  - the body deep-equals `{ textQuery: "ramen", pageSize: 20, languageCode: "en", locationRestriction: { rectangle: { low: { latitude: 18.53, longitude: 73.88 }, high: { latitude: 18.55, longitude: 73.91 } } } }`;
  - the serialized request (URL + headers + body) contains no `"Cookie"`, `"User-Agent"` or `"Referer"` key.
- "kind search adds includedType": `includedType: "restaurant"` → the body also has `includedType: "restaurant"` and `strictTypeFiltering: true`.
- "area request": `lookupArea("Koregaon Park, Pune")` → body `{ textQuery: "Koregaon Park, Pune", pageSize: 1, languageCode: "en" }`, field mask `AREA_FIELD_MASK`.
- "AT27: status mapping", for each of `searchText` and `lookupArea`:
  - timeout (fake timers; the stub never resolves until aborted) → `timeout`;
  - rejecting fetch → `network`;
  - 429 with body `{"error":{"message":"Quota exceeded for quota metric ..."}}` → `quota`;
  - 429 with `{"error":{"status":"RESOURCE_EXHAUSTED"}}` → `rate_limit`;
  - 401 and 403 → `auth`; 500 and 503 → `server_error`; 404 → `http_error`;
  - 200 with `not json` → `invalid_response`; 200 with `{"places": 5}` → `invalid_response`.
- "honours the 3 s abort, no retry": stub resolves after 3.1 s → `timeout`, one call.
- "parses a full place": a fixture place with every field →
  - the exact `RawPlace` (price `PRICE_LEVEL_MODERATE` → 2, currency `INR`, shortArea from `neighborhood` over `locality`, photo name and author);
  - a place with `priceLevel` but no `priceRange` → `priceLevel` set and `priceCurrency: null`; `priceRange` with only `endPrice` → `priceCurrency: null` (only `startPrice.currencyCode` is read);
  - a place with only `id` → all nulls / `[]`;
  - a place without `id` is dropped;
  - `{}` → `[]`.
- "parses the area": `{ places: [{ id, types, viewport: { low, high } }] }` → `AreaCandidate` with bounds; `{}` → `value: null`; a viewport missing `high` → `viewport: null`.
- "AT34 (client): photo":
  - a valid name → one GET to `…/v1/places/x/photos/y/media?maxWidthPx=800` with headers exactly `{ "X-Goog-Api-Key": key }`, and the bytes plus content type returned;
  - `"../secret"` → `invalid_response`, zero calls;
  - `text/html` → `invalid_response`; `content-length` 6,000,000 → `invalid_response`; 500 → `server_error`.
- "AT41: never logs": across all the cases above, every console spy has zero calls; a returned failure object has only the key `ok` and `reason`; no input text (`"ramen"`, the area) appears in any returned value for failures.
- "fixed log names" (in `google.test.ts`, importing `logEvent`): `logEvent("places_build_failed")` and `logEvent("session_create_failed")` each produce exactly one `console.warn` call, `[preferences] places_build_failed` / `[preferences] session_create_failed` (typecheck proves both are in `LogEvent`).
- "AT37/AT48: no details endpoint": the module's exports are exactly the documented names (`Object.keys(await import("./google"))` sorted).

`src/app/places-privacy.test.ts`: the six scans listed under *Design* (read files with `readdirSync(..., { recursive: true })`, excluding `*.test.ts`, as `async-swipe-copy.test.ts` does), named "AT46/AT47: key only in places/server.ts", "AT47: no NEXT_PUBLIC_GOOGLE", "AT33: no Google hosts in src/app", "R7: no geolocation", "R33: google.ts never logs", "AT48: no details endpoint".

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/places src/app/places-privacy.test.ts` passes, and `npm test` passes
- [ ] `grep -rn "GOOGLE_PLACES_API_KEY" src .github` lists only `src/lib/places/server.ts` and the test
- [ ] One commit on the feature branch: `T07: Google Places client and new log events`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Using the client anywhere (T10, T11, T14).
- Classification of the area result (T04 `classifyArea`) or eligibility (T04).
- Any real Google request (no key exists here; automated tests never call Google, R39).

## Notes / blocked reason
