# T04: Google Autocomplete client

Feature: area-autocomplete
Status: done
Model: sonnet
Depends on: T02
Parallel group: C (with T08)
Covers: AT5 (parse part), AT8, AT16 (no key), AT17 (status mapping)

## Goal
`autocompleteAreas(text, options)` calls Places Autocomplete (New) by plain `fetch` and returns parsed predictions or a typed failure. `autocompleteAreasWithEnv(text)` in `server.ts` wires the key.

## Context to read first
- `CLAUDE.md` (Google Places API section; `server.ts` is the only reader of `GOOGLE_PLACES_API_KEY`; `src/lib/places` never logs)
- `src/lib/places/google.ts` (`timedFetch`, `failureForStatus`, `PlacesOptions`, `PlacesResult`, the `post` helper: copy its shape)
- `src/lib/places/google.test.ts` (the `stub` fetch helper and console-spy style: copy them)
- `src/lib/places/server.ts`
- `src/lib/core/area-suggest.ts` (`RawPrediction`, from T02)
- T01 *Notes → Plan corrections* and *Hand-off* (apply any URL, mask or type-name corrections)

## Design (copied from plan.md)
File `src/lib/places/autocomplete.ts` (no `server-only`, no logging):
```ts
export const AUTOCOMPLETE_URL = "https://places.googleapis.com/v1/places:autocomplete";
export const AUTOCOMPLETE_FIELD_MASK =
  "suggestions.placePrediction.placeId,suggestions.placePrediction.types,suggestions.placePrediction.structuredFormat";
export const AUTOCOMPLETE_PRIMARY_TYPES = ["locality", "sublocality", "sublocality_level_1", "neighborhood", "postal_town"] as const;
export const AUTOCOMPLETE_TIMEOUT_MS = 3000;
export function buildAutocompleteBody(text: string): Record<string, unknown>;
export function autocompleteAreas(text: string, o: PlacesOptions): Promise<PlacesResult<RawPrediction[]>>;
```
- No key (`undefined` or `""`) → `{ ok: false, reason: "no_key" }`, zero fetches.
- One `POST AUTOCOMPLETE_URL` via `timedFetch(url, init, o.timeoutMs ?? AUTOCOMPLETE_TIMEOUT_MS, o.fetch)`.
  - `init`: `method: "POST"`, `headers` exactly `{ "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": AUTOCOMPLETE_FIELD_MASK }`, `body: JSON.stringify(buildAutocompleteBody(text))`, `redirect: "error"`, `cache: "no-store"`.
- `buildAutocompleteBody(text)` = `{ input: text, languageCode: "en", includedPrimaryTypes: [...AUTOCOMPLETE_PRIMARY_TYPES] }`. Exactly these three keys: no `locationBias`, `locationRestriction`, `origin`, `regionCode`, `includedRegionCodes`, `sessionToken`, `includeQueryPredictions`.
- Outcomes:
  - `timedFetch` not ok → its reason (`timeout` / `network`).
  - Body read throws → `network`.
  - Non-2xx → `failureForStatus(status, text)`.
  - `JSON.parse` throws, or the value isn't an object → `invalid_response`.
  - `suggestions` present but not an array → `invalid_response`.
- Parsing: `suggestions` missing → `[]`. For each entry `e`, take `p = e.placePrediction`; skip if it isn't an object or `p.placeId` isn't a string. Then:
  - `types`: string entries of `p.types` (not an array → `[]`);
  - `main`: `p.structuredFormat.mainText.text` if a string, else null;
  - `secondary`: `p.structuredFormat.secondaryText.text` if a string, else null.

  No filtering by type here (core `filterPredictions` does that in T06).
- The whole function is in try/catch → `invalid_response`. It never throws and never logs.

`src/lib/places/server.ts`: add
```ts
export function autocompleteAreasWithEnv(text: string): Promise<PlacesResult<RawPrediction[]>> {
  return autocompleteAreas(text, { apiKey: process.env.GOOGLE_PLACES_API_KEY, fetch: globalThis.fetch });
}
```

## Files
- Create: `src/lib/places/autocomplete.ts`, `src/lib/places/autocomplete.test.ts`
- Modify: `src/lib/places/server.ts`

## Steps
1. Write the tests; see them fail.
2. Implement `autocomplete.ts`, importing `timedFetch`, `failureForStatus` and the types from `./google`.
3. Add the `server.ts` wrapper.
4. `npm run check`, `npm test` (the existing `places-privacy.test.ts` must stay green: the key is still read only in `server.ts`, and `src/lib/places` has no `console.` / `logEvent`).

## Tests
File `src/lib/places/autocomplete.test.ts`. Reuse the `stub`, `json`, `status` and console-spy helpers pattern from `google.test.ts`. Every test ends with "no console calls".
- "AT16: no key → no_key, zero calls" for `apiKey: undefined` and `""`.
- "AT8: request contents" (text `"Kore"`):
  - exactly one call, URL === `AUTOCOMPLETE_URL`, `method: "POST"`, `redirect: "error"`, `cache: "no-store"`;
  - `Object.keys(headers).sort()` equals `["Content-Type", "X-Goog-Api-Key", "X-Goog-FieldMask"]` (nothing like `X-Forwarded-For` or `User-Agent`);
  - `JSON.parse(body)` deep-equals `{ input: "Kore", languageCode: "en", includedPrimaryTypes: [...AUTOCOMPLETE_PRIMARY_TYPES] }`;
  - `includedPrimaryTypes.length <= 5`;
  - the body string contains none of `locationBias`, `locationRestriction`, `origin`, `regionCode`, `sessionToken`, `latitude`.
- "AT5: parses place predictions in order":
  - Google returns 3 `placePrediction`s (neighbourhood, restaurant, postal code) plus one `queryPrediction` entry.
  - Result: 3 items in the same order with the right `placeId`, `types`, `main`, `secondary`. The query prediction is skipped, and nothing is filtered by type here.
- "missing structuredFormat → main and secondary null"; "missing secondaryText → secondary null"; "non-string types entries dropped".
- "skips entries without a string placeId".
- "empty object `{}` → ok with []".
- "AT17: status mapping":
  - 429 with body containing `"quota"` → `quota`;
  - 429 without it → `rate_limit`;
  - 401 and 403 → `auth`;
  - 500 and 503 → `server_error`;
  - 400 → `http_error`.
- "AT17: invalid JSON → invalid_response"; "`suggestions: 3` → invalid_response"; "JSON `null` → invalid_response".
- "AT17: timeout → timeout": with `vi.useFakeTimers()`, a fetch that never resolves until aborted (rejects on `signal` abort); advance 3000 ms → `{ ok: false, reason: "timeout" }`.
- "network error → network": fetch rejects with `TypeError`.
- "never throws": fetch returns a `Response` whose `text()` rejects → `network`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/places/autocomplete.test.ts src/app/places-privacy.test.ts` passes; `npm test` green
- [ ] One commit on the feature branch: `T04: Google Autocomplete client`
- [ ] This file's `Status:` is `done` (or `blocked` with the reason below)

## Out of scope
- Filtering, the endpoint and logging (T06). The ID lookup (T05). Any change to `google.ts`.

## Notes / blocked reason

Implemented as designed with T01's corrected primary types. No deviations; no files outside the list. Note: the stub timeout test uses fake timers with an abort-rejecting fetch.
