# T07b: Google client: Place Details, photo media, avatars

Feature: real-places
Status: done
Model: sonnet
Depends on: T07 (`timedFetch`, `failureForStatus`, `parsePriceLevel`, `PlacesOptions`, `PlacesResult`, `server.ts`)
Parallel group: D (with T05, T09, T11; disjoint files)
Covers: AT21 (details and image request contents), AT34 (client part), AT35 (photo failure), AT41, AT55 (details failure mapping); R16, R26, R27, R33, R39, R45, R46

## Goal
Injected client functions for **Place Details (New)** by place ID, **Place Photos** media (two hops: `skipHttpRedirect=true` with the key, then a header-less fetch of the returned `photoUri`, so the key never leaves `places.googleapis.com`), and fetching a photo author's **avatar** from Google's image host, with the same no-key, one-attempt, never-throw, never-log rules as T07. The `server-only` wrapper gains the three `…WithEnv` functions.

## Context to read first
- `CLAUDE.md` (Next 16 gotchas: `server-only`; never log errors)
- `.claude/features/real-places/spec.md`: R16, R26, R27, R45, R46, A9, AT21, AT34, AT35, AT55
- `.claude/features/real-places/plan.md` → *Integrations' pure parts* (details client), *Fixed lists* (patterns)
- `.claude/features/real-places/tasks/T01b-verify-details-avatars-logo.md` → *Notes → Plan corrections* (already applied below by the senior-developer: photo name ≤ 1000, the `=s100-p-k-no-mo` test; read for background) and *Notes for the senior-developer* (photo redirect and the key)
- `src/lib/places/google.ts` + `google.test.ts` (T07: helpers, stub style), `src/lib/places/server.ts`, `src/lib/core/places.ts` (T03: `PlaceDetails`, `PLACE_ID_RE`, `PHOTO_NAME_RE`, `AVATAR_HOST_RE`)

## Design (copied from plan.md)
**`src/lib/places/details.ts`** (no `server-only`):
```ts
export const DETAILS_FIELD_MASK = "id,displayName,addressComponents,rating,userRatingCount,priceLevel,priceRange,photos";
export const DETAILS_TIMEOUT_MS = 3000;
export const PHOTO_URI_TIMEOUT_MS = 3000;   // hop 1 (JSON)
export const MEDIA_TIMEOUT_MS = 4000;       // hop 2 (photo bytes) and avatars
export const PHOTO_MAX_BYTES = 5_000_000;
export const AVATAR_MAX_BYTES = 1_000_000;
export function detailsUrl(placeId: string): string;  // `https://places.googleapis.com/v1/places/${placeId}?languageCode=en`
export async function getPlaceDetails(placeId: string, o: PlacesOptions): Promise<PlacesResult<PlaceDetails>>;
export type MediaResult = { ok: true; contentType: string; body: ArrayBuffer } | { ok: false; reason: PlacesFailure };
export async function fetchPhotoMedia(photoName: string, maxWidthPx: number, o: PlacesOptions): Promise<MediaResult>;
// hop 1: GET photoUriRequestUrl(photoName, maxWidthPx) with the key → JSON { name, photoUri }; hop 2: GET photoUri, no headers
export function photoUriRequestUrl(photoName: string, maxWidthPx: number): string;
// `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=${maxWidthPx}&skipHttpRedirect=true`
export function googleImageUrl(raw: unknown): string | null;
// string; trim; leading "//" → "https:" + rest; ≤ 1000 chars; new URL parses; protocol "https:"; hostname matches AVATAR_HOST_RE; else null.
// Used for hop 2's photoUri and for fetchAvatar's input (same host/redirect limits for both).
export async function fetchAvatar(avatarUrl: string, sizePx: number, o: PlacesOptions): Promise<MediaResult>;
export function avatarUrlAtSize(url: string, px: number): string;
// if the URL ends with "=s<digits>" optionally followed by "-<letters, digits, dashes>", replace the digits with px; else unchanged
```
Rules:
- **No key** → `no_key` with no fetch, for all three (avatars too: without a key there are no tokens and no Google requests at all).
- **Validate before fetching**, else `invalid_response` and no fetch: `getPlaceDetails` needs `PLACE_ID_RE`; `fetchPhotoMedia` needs `PHOTO_NAME_RE` and ≤ 1000 chars (T01b), and `1 ≤ maxWidthPx ≤ 4800`; `fetchAvatar` needs `googleImageUrl(avatarUrl)` non-null (https, `AVATAR_HOST_RE`).
- **Requests** (all `cache: "no-store"`, `signal` from `timedFetch`):
  - details: `GET detailsUrl(placeId)`, headers **exactly** `{ "X-Goog-Api-Key": key, "X-Goog-FieldMask": DETAILS_FIELD_MASK }`, timeout `o.timeoutMs ?? DETAILS_TIMEOUT_MS`;
  - photo hop 1: `GET photoUriRequestUrl(photoName, maxWidthPx)`, headers exactly `{ "X-Goog-Api-Key": key }`, `redirect: "error"`, timeout `PHOTO_URI_TIMEOUT_MS`. Accept only 200 with a JSON object whose `photoUri` gives `googleImageUrl(photoUri) !== null`; anything else → that failure (status via `failureForStatus` with the 403 → `quota` override; bad JSON, missing `photoUri`, or a host outside `AVATAR_HOST_RE` → `invalid_response`) and **no hop 2**;
  - photo hop 2: `GET googleImageUrl(photoUri)` with **no headers at all**, `redirect: "error"` (a redirect makes fetch reject → `network`), timeout `MEDIA_TIMEOUT_MS`; status via plain `failureForStatus` (no 403 override); media checks below with `PHOTO_MAX_BYTES`. The key never leaves `places.googleapis.com` (user decision 2026-11-16, plan P21);
  - avatar: `GET avatarUrlAtSize(avatarUrl, sizePx)` with **no headers at all** (the key never goes to googleusercontent), `redirect: "error"`, timeout `MEDIA_TIMEOUT_MS`.
- **Status** via `failureForStatus`, except a **photo hop-1 403 → `quota`** (T01: Place Photos documents 403 for quota exceeded). Details 404 and photo hop-1 400 ("name expired") → `http_error`.
- **Media accepted** (photo hop 2 and avatars) only on 200 with `content-type` starting with `image/jpeg`, `image/png`, `image/webp` or `image/gif`, and size ≤ the cap (`PHOTO_MAX_BYTES` / `AVATAR_MAX_BYTES`; check `content-length` first when present, then the body length); else `invalid_response`.
- **Details parsing** (Zod, tolerant per field; unparsable JSON or a non-object → `invalid_response`):
  - `id` (string) ?? null; `name = displayName?.text ?? null`; `rating` (number) ?? null; `ratingCount = userRatingCount ?? null`; `priceLevel = parsePriceLevel(priceLevel)`; `priceCurrency = priceRange?.startPrice?.currencyCode ?? null` (only `startPrice`);
  - `shortArea` = `longText` of the first `addressComponents` entry whose `types` include `neighborhood`; else `sublocality_level_1`; else `sublocality`; else `locality`; else null;
  - `photo` = `photos?.[0]` with a string `name` → `{ name, authorName: authorAttributions?.[0]?.displayName ?? null, authorUri: …[0]?.uri ?? null, authorPhotoUri: …[0]?.photoUri ?? null, googleMapsUri: photos[0].googleMapsUri ?? null }`; else null.
  - URLs stay as Google sent them (core `toPlaceView` normalises `//` and checks hosts, T05).
- Never throws, never logs, never puts a body, key, place ID, photo name or URL into a failure value.

**`src/lib/places/server.ts`** (add):
```ts
export function getPlaceDetailsWithEnv(placeId: string): Promise<PlacesResult<PlaceDetails>>;
export function fetchPhotoMediaWithEnv(photoName: string, maxWidthPx: number): Promise<MediaResult>;
export function fetchAvatarWithEnv(avatarUrl: string, sizePx: number): Promise<MediaResult>;
```

## Files
- Create: `src/lib/places/details.ts`, `src/lib/places/details.test.ts`
- Modify: `src/lib/places/server.ts`

## Steps
1. Apply T01b's corrections to the constants above. Write the tests; see them fail.
2. Implement.
3. `npx vitest run src/lib/places`, `npm test`, `npm run check`.

## Tests
`src/lib/places/details.test.ts` (reuse T07's stub and spies). `KEY = "test-key"`.
- "AT6: no key → no_key, zero calls" for all three functions.
- "AT21: details request": `getPlaceDetails("ChIJabc", …)` → one GET to `https://places.googleapis.com/v1/places/ChIJabc?languageCode=en`; headers deep-equal `{ "X-Goog-Api-Key": KEY, "X-Goog-FieldMask": DETAILS_FIELD_MASK }`; no body; no `Cookie`, `User-Agent` or `Referer` key.
- "AT21: photo request, key stays on places.googleapis.com": stub hop 1 → 200 `{"name":"places/ChIJabc/photos/ph1/media","photoUri":"https://lh3.googleusercontent.com/place-photos/abc=s800"}`, hop 2 → 200 `image/jpeg`. `fetchPhotoMedia("places/ChIJabc/photos/ph1", 800, …)` → exactly two GETs: (1) `https://places.googleapis.com/v1/places/ChIJabc/photos/ph1/media?maxWidthPx=800&skipHttpRedirect=true`, headers exactly `{ "X-Goog-Api-Key": KEY }`, `redirect: "error"`; (2) `https://lh3.googleusercontent.com/place-photos/abc=s800`, `headers` absent or empty, `redirect: "error"`; the serialized second request doesn't contain `KEY`; result `{ ok: true, contentType: "image/jpeg" }`. A protocol-relative `"//lh4.googleusercontent.com/p/x"` → hop 2 to `https://lh4.googleusercontent.com/p/x`.
- "photo hop 1 refusals → no hop 2": hop-1 `photoUri` of `"https://evil.com/x.jpg"`, `"http://lh3.googleusercontent.com/x"`, `"https://lh3.googleusercontent.com.evil.com/x"`, `"https://places.googleapis.com/x"`, missing, `42`, a 1001-char lh3 URL; hop-1 body `not json`; hop-1 200 with `content-type: image/jpeg` bytes → `invalid_response`, exactly **one** call each. Hop 1 403 → `quota`, 400 → `http_error`, 500 → `server_error`, timeout (fake timers past 3 s) → `timeout`, one call each.
- "photo hop 2 failures": hop 2 rejects (as fetch does on a redirect with `redirect: "error"`) → `network`; hop 2 403 → `auth` (no override); 404 → `http_error`; timeout past 4 s → `timeout`. Two calls each, no retry.
- "AT21: avatar request has no key": `fetchAvatar("https://lh3.googleusercontent.com/a-/xyz=s128-c", 64, …)` → one GET to `https://lh3.googleusercontent.com/a-/xyz=s64-c`, `headers` absent or empty, `redirect: "error"`; the serialized request doesn't contain `KEY`.
- "inputs validated before fetch": details `"a b"` and `""`; photo `"../secret"`, `"places/x/photos/y/media"`, a pattern-valid 1001-char name (a 1000-char one is fetched), width 0 and 5000; avatar `"https://evil.com/a.png"`, `"http://lh3.googleusercontent.com/a"`, `"https://lh3.googleusercontent.com.evil.com/a"`, `"not a url"` → `invalid_response`, zero calls each.
- "AT55: details failure mapping": timeout (fake timers past 3 s) → `timeout`; rejecting fetch → `network`; 429 quota body → `quota`; 403 → `auth`; 404 → `http_error`; 500 → `server_error`; `not json` → `invalid_response`. One call each, no retry.
- "parses full details": a fixture with every field (`priceLevel PRICE_LEVEL_EXPENSIVE`, `priceRange.startPrice.currencyCode "GBP"`, address components with both `locality` and `neighborhood`, `photos[0]` with `name`, `googleMapsUri` and one attribution with `displayName`, `uri: "//maps.google.com/maps/contrib/1"`, `photoUri: "//lh3.googleusercontent.com/a-/x=s100"`) → the exact `PlaceDetails` (shortArea from `neighborhood`, URLs unchanged). Only `id` → all other fields null. `priceRange` with only `endPrice` → `priceCurrency: null`. `photos[0]` without `name` → `photo: null`. `displayName` missing → `name: null` (the view layer makes it couldn't-load).
- "AT34/AT35: media" (hop 1 stubbed OK, these are hop-2 replies): photo 200 `image/jpeg` → `{ ok: true, contentType, body }`; `text/html` → `invalid_response`; `content-length` 6,000,000 → `invalid_response`; a 6 MB body with no `content-length` → `invalid_response`. Avatar 200 `image/png` → ok; a 2 MB body → `invalid_response`.
- "avatarUrlAtSize": `"…/x=s128-c"` → `"…/x=s64-c"`; `"…/x=s128"` → `"…/x=s64"`; `"…/AD_cFT-b=s100-p-k-no-mo"` → `"…/AD_cFT-b=s64-p-k-no-mo"` (Google's documented form, T01b G6); `"…/x"` → unchanged; `"…/x=w200-h200"` → unchanged.
- "AT41: never logs": zero console calls across the file; failure values have only `ok` and `reason`; no place ID, photo name or URL appears in any failure value.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/places src/app/places-privacy.test.ts` passes (T07's scan bans `console.`/`logEvent` under `src/lib/places/`), and `npm test` passes
- [ ] One commit on the feature branch: `T07b: Google client: Place Details, photo media, avatars`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Turning details into a view (T05), sealing photo refs (T14), the routes (T14, T14b), logging failures (callers log fixed names).

## Notes / blocked reason
Implemented as designed. No deviations; only `server.ts` touched outside the new files (imports plus three `…WithEnv` functions). Details: `photoUri` returned from hop 1 is passed on unchanged apart from the `//` to `https:` normalisation (`googleImageUrl`). A non-integer `maxWidthPx` is rejected as `invalid_response`.
