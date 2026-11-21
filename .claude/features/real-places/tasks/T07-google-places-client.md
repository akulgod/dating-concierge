# T07: Google client: area lookup, Text Search, log events, key wrapper

Feature: real-places
Status: done
Model: sonnet
Depends on: T03 (types `RawPlace`, `AreaCandidate`, `TextSearchRequest`, `Bounds`)
Parallel group: C (with T04, T08; disjoint files)
Covers: AT6 (no key → no call), AT21 (lookup and search request contents), AT27 (status mapping), AT33 (no Google hosts in `src/app`), AT41 (client never logs), AT46, AT47 (key confinement); R16, R26, R33, R39

## Goal
A dependency-injected Google Places (New) client for the area lookup and Text Search, mirroring `src/lib/llm/interpret.ts`, with shared request/status helpers that T07b reuses for Place Details and media. A `server-only` wrapper is the only reader of `GOOGLE_PLACES_API_KEY`. Add every new fixed `logEvent` name the feature uses, the `.env.example` entry, and a source-scan privacy test.

## Context to read first
- `CLAUDE.md` (OpenAI API section: the pattern to mirror; Next 16 gotchas: `server-only`, never log errors)
- `.claude/features/real-places/spec.md`: R4, R16, R23, R26, R33, R39
- `.claude/features/real-places/plan.md` → *Integrations' pure parts* (Google client, server wrapper), *Fixed lists* (price level)
- `.claude/features/real-places/tasks/T01b-verify-details-avatars-logo.md` → *Notes → Plan corrections* (apply any that touch this file)
- `src/lib/llm/interpret.ts` (abort/timeout pattern, never throws), `src/lib/llm/server.ts`, `src/lib/llm/interpret.test.ts` (stub `fetch` helper, console spies)
- `src/lib/core/log-event.ts`, `.env.example`, `src/app/s/[code]/views/async-swipe-copy.test.ts` (how source tests read files)

## Design (copied from plan.md)
**`src/lib/core/log-event.ts`**: add
```ts
export type PlacesFailure = "no_key" | "timeout" | "network" | "rate_limit" | "quota" | "auth"
  | "server_error" | "http_error" | "invalid_response";
export type PlacesFallbackReason = PlacesFailure | "too_few" | "stuck";
// LogEvent gains:
//   `places_fallback:${PlacesFallbackReason}` | "area_unresolved" | "area_too_precise" | "area_lookup_failed"
//   | "places_details_failed" | "places_photo_failed" | "places_rank_fallback" | "places_build_failed" | "session_create_failed"
```
Update its header comment: real-places too; never log the area, free text, query, Google bodies, place names, photo names or avatar URLs. `places_build_failed` = an unexpected exception in the pool build or its scheduling; `session_create_failed` = any failure in `createSession`, replacing its `console.error(err)`.

**`src/lib/places/google.ts`** (no `server-only`; key and fetch injected):
```ts
export const PLACES_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";
export const PLACES_TIMEOUT_MS = 3000;
export const AREA_FIELD_MASK = "places.id,places.types,places.viewport";
export const SEARCH_FIELD_MASK = "places.id,places.displayName,places.types,places.location,places.businessStatus,"
  + "places.rating,places.userRatingCount,places.priceLevel";
export type PlacesOptions = { apiKey: string | undefined; fetch: typeof fetch; timeoutMs?: number };
export type PlacesResult<T> = { ok: true; value: T } | { ok: false; reason: PlacesFailure };
export function buildAreaBody(text: string): Record<string, unknown>;   // { textQuery: text, pageSize: 1, languageCode: "en" }
export function buildSearchBody(req: TextSearchRequest): Record<string, unknown>;
// { textQuery, pageSize: 20, languageCode: "en",
//   locationRestriction: { rectangle: { low: { latitude: south, longitude: west }, high: { latitude: north, longitude: east } } },
//   ...(includedType ? { includedType, strictTypeFiltering: true } : {}) }
export async function lookupArea(text: string, o: PlacesOptions): Promise<PlacesResult<AreaCandidate | null>>;
export async function searchText(req: TextSearchRequest, o: PlacesOptions): Promise<PlacesResult<RawPlace[]>>;
// Shared helpers (T07b uses them):
export async function timedFetch(url: string, init: RequestInit, timeoutMs: number, f: typeof fetch):
  Promise<{ ok: true; res: Response } | { ok: false; reason: "timeout" | "network" }>;
export function failureForStatus(status: number, bodyText: string): PlacesFailure;
// 429 → /quota/i.test(bodyText) ? "quota" : "rate_limit"; 401/403 → "auth"; ≥ 500 → "server_error"; other non-2xx → "http_error"
export function parsePriceLevel(v: unknown): 1 | 2 | 3 | 4 | null;
// PRICE_LEVEL_INEXPENSIVE 1, _MODERATE 2, _EXPENSIVE 3, _VERY_EXPENSIVE 4; PRICE_LEVEL_FREE, _UNSPECIFIED, anything else → null
```
- **No key** (`!apiKey`) → `{ ok: false, reason: "no_key" }` and `fetch` is never called.
- **One attempt.** `timedFetch` aborts after `timeoutMs` with an `AbortController` (`timeout` if our timer aborted, else `network`). No retry. **Never throws, never logs**, never puts a body, key or input text into a returned value.
- **POST:** `method: "POST"`, headers **exactly** `{ "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": mask }`, `body: JSON.stringify(build…Body(...))`, `cache: "no-store"`, `signal`.
- **Parsing** (Zod, tolerant per field):
  - A missing `places` → `[]`. `places` present but not an array → `invalid_response`. Unparsable JSON → `invalid_response`. A place without a string `id` is dropped.
  - `name = displayName?.text ?? null`; `types ?? []`; `location = { lat, lng }` when both finite, else null; `businessStatus ?? null` (any string kept as given); `rating` (number) ?? null; `ratingCount = userRatingCount ?? null`; `priceLevel = parsePriceLevel(priceLevel)`.
  - Area: the first place → `{ id, types ?? [], viewport }`, `viewport = { south: low.latitude, west: low.longitude, north: high.latitude, east: high.longitude }` if all four finite, else null. No places → `{ ok: true, value: null }`.
- The search mask has no photos, address or price range (names come fresh from Place Details on view, R45); the ranking uses rating, count and price level from these results in memory (R19).

**`src/lib/places/server.ts`** (`import "server-only"`; the **only** file that reads `process.env.GOOGLE_PLACES_API_KEY`):
```ts
export function hasPlacesKey(): boolean;
export function lookupAreaWithEnv(text: string): Promise<PlacesResult<AreaCandidate | null>>;
export function searchTextWithEnv(req: TextSearchRequest): Promise<PlacesResult<RawPlace[]>>;
```
Each passes `{ apiKey: process.env.GOOGLE_PLACES_API_KEY, fetch: globalThis.fetch }`. Top comment: server-only, never `NEXT_PUBLIC_`, not set in CI or cloud sessions (everything then falls back, R39). T07b and T14 add functions here.

**`.env.example`**: add after `LLM_CALL_LOG=`:
```
# Server only. Google Places API (New) key for real places (.claude/features/real-places). Optional:
# when empty, every new session is curated (no area) and no Google call is made. Set in Vercel
# (Production and Preview) and your local .env.local only; never in CI, claude.ai/code environment
# variables or NEXT_PUBLIC_*. Spend is capped by the daily quotas set in Google Cloud.
GOOGLE_PLACES_API_KEY=
```

**`src/app/places-privacy.test.ts`** (new source scan; later tasks put their scans in their own files):
- "AT46/AT47: key only in places/server.ts": `GOOGLE_PLACES_API_KEY` appears in exactly one non-test file under `src/` (`src/lib/places/server.ts`).
- "AT47: no NEXT_PUBLIC_GOOGLE": no file under `src/` contains `NEXT_PUBLIC_GOOGLE`.
- "AT33: no Google hosts in src/app": no non-test file under `src/app/` contains `googleapis.com`, `googleusercontent.com` or `gstatic.com`.
- "R7: no geolocation": no file under `src/` contains `navigator.geolocation` or `getCurrentPosition`.
- "R33: the Google client never logs": no file under `src/lib/places/` (non-test) contains `console.` or `logEvent`.

## Files
- Create: `src/lib/places/google.ts`, `src/lib/places/google.test.ts`, `src/lib/places/server.ts`
- Create: `src/app/places-privacy.test.ts`
- Modify: `src/lib/core/log-event.ts`, `.env.example`

## Steps
1. Write the tests; see them fail.
2. Implement `google.ts`, `server.ts`, the log events and `.env.example`.
3. `npx vitest run src/lib/places src/app/places-privacy.test.ts`, `npm test`, `npm run check`.

## Tests
`src/lib/places/google.test.ts`, with a stub `fetch` (copy `stub()` and the console spies from `interpret.test.ts`). `B = { south: 18.53, west: 73.88, north: 18.55, east: 73.91 }`.
- "AT6/AT46: no key → no_key, zero calls" for `lookupArea` and `searchText` (`apiKey: undefined` and `""`).
- "AT21: search request contents": `searchText({ textQuery: "ramen", includedType: null, bounds: B }, …)` → one call to `PLACES_SEARCH_URL`, POST; headers deep-equal the three; body deep-equals `{ textQuery: "ramen", pageSize: 20, languageCode: "en", locationRestriction: { rectangle: { low: { latitude: 18.53, longitude: 73.88 }, high: { latitude: 18.55, longitude: 73.91 } } } }`; the serialized request has no `Cookie`, `User-Agent` or `Referer` key; the field mask equals `SEARCH_FIELD_MASK` and contains no `photos`, `addressComponents` or `priceRange`.
- "kind search adds includedType": `includedType: "video_arcade"` → body also has `includedType: "video_arcade"`, `strictTypeFiltering: true`.
- "AT21: area request": `lookupArea("Koregaon Park, Pune")` → body `{ textQuery: "Koregaon Park, Pune", pageSize: 1, languageCode: "en" }`, mask `AREA_FIELD_MASK`.
- "AT27: status mapping", for both functions: timeout (fake timers; the stub resolves only on abort) → `timeout`; rejecting fetch → `network`; 429 with `{"error":{"message":"Quota exceeded for quota metric …"}}` → `quota`; 429 with `{"error":{"status":"RESOURCE_EXHAUSTED"}}` → `rate_limit`; 401, 403 → `auth`; 500, 503 → `server_error`; 404 → `http_error`; 200 `not json` → `invalid_response`; 200 `{"places": 5}` → `invalid_response`.
- "honours the 3 s abort, no retry": resolving after 3.1 s → `timeout`, one call.
- "parses a full place": all fields → the exact `RawPlace`; `PRICE_LEVEL_MODERATE` → 2; `PRICE_LEVEL_FREE` and `PRICE_LEVEL_UNSPECIFIED` → null; `FUTURE_OPENING` kept as the status string; a place with only `id` → nulls / `[]`; a place without `id` dropped; `{}` → `[]`.
- "parses the area": `{ places: [{ id, types, viewport: { low, high } }] }` → `AreaCandidate`; `{}` → `value: null`; a viewport missing `high` → `viewport: null`.
- "parsePriceLevel" and "failureForStatus" direct cases as above.
- "AT41: never logs": across every case, every console spy has zero calls; a failure object has only the keys `ok` and `reason`; no input text (`"ramen"`, the area) appears in any failure value.
- "fixed log names" (importing `logEvent`): `logEvent("places_details_failed")`, `logEvent("places_build_failed")` and `logEvent("session_create_failed")` each produce one `console.warn` with `[preferences] <name>`.

`src/app/places-privacy.test.ts`: the five scans under *Design* (read files with `readdirSync(..., { recursive: true })`, excluding `*.test.ts`).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/places src/app/places-privacy.test.ts` passes, and `npm test` passes
- [ ] `grep -rn "GOOGLE_PLACES_API_KEY" src .github` lists only `src/lib/places/server.ts` and the test
- [ ] One commit on the feature branch: `T07: Google client: area lookup, Text Search, log events, key wrapper`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Place Details, photo media and avatars (T07b). Using the client anywhere (T10, T11).
- Area classification or eligibility (T04). Any real Google request (R39).

## Notes / blocked reason
Done. No deviations. `timedFetch` merges `signal` into the init it is given, so T07b can pass GET inits. The `post` helper in `google.ts` is private (Text Search URL only); T07b should reuse `timedFetch`, `failureForStatus`, `parsePriceLevel`. The `NEXT_PUBLIC_GOOGLE` scan splits the literal so the test file doesn't match itself.
