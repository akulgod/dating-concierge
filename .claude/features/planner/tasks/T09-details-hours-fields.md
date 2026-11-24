# T09: Hours fields on results-row details fetches

Feature: planner
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T04; **the user's answer to plan.md question 1 (V3 terms)**. If the answer is "drop the hours check", this task is cancelled.
Covers: AT19 (fetch side), AT20a (default mask), AT21 (masks), AT22 (hours never in a view), AT23 (card route unchanged)

## Goal
`getPlaceDetails` can request `currentOpeningHours` and `regularOpeningHours`, through the same single request, when asked. A new loader returns each view together with its parsed hours. Every existing caller (swipe page, card route, near-miss rows) keeps today's exact mask and code path.

## Context to read first
- `CLAUDE.md` (Google Places section: fetched on every view, never stored or cached; principle 6)
- `src/lib/places/details.ts`, `src/lib/places/details.test.ts`
- `src/lib/places/server.ts` (`getPlaceDetailsWithEnv`)
- `src/lib/place-view-loader.ts`
- `src/lib/core/places.ts` (`PlaceDetails`), `src/lib/core/place-view.ts` (`PlaceViewSchema` is strict; `toPlaceView`)
- `src/lib/core/opening-hours.ts` (T04: `parseOpeningHours`, `PlaceHours`)
- `src/app/places-details-privacy.test.ts`, `src/app/s/[code]/card/[card]/route.ts`
- `.claude/features/planner/plan.md` *Step 0* V1 (both fields are Place Details Enterprise, the same SKU as today)

## Design (copied from plan.md)
- `src/lib/core/places.ts`: `PlaceDetails` gains `hours?: PlaceHours` (absent unless requested), with `import type { PlaceHours } from "./opening-hours"`.
- `src/lib/places/details.ts`:
  - `export const DETAILS_HOURS_FIELD_MASK = DETAILS_FIELD_MASK + ",currentOpeningHours,regularOpeningHours";` → exactly `id,displayName,addressComponents,rating,userRatingCount,priceLevel,priceRange,photos,currentOpeningHours,regularOpeningHours`;
  - `getPlaceDetails(placeId: string, o: PlacesOptions, opts: { hours: boolean } = { hours: false })`. The header `X-Goog-FieldMask` is `opts.hours ? DETAILS_HOURS_FIELD_MASK : DETAILS_FIELD_MASK`. URL, method, other headers, `redirect: "error"` and `cache: "no-store"` are unchanged;
  - after `parseDetails(json)`: if `opts.hours`, set `value.hours = { current: parseOpeningHours(raw.currentOpeningHours, "current"), regular: parseOpeningHours(raw.regularOpeningHours, "regular") }`. Otherwise leave `hours` absent, even if the response contains hours fields;
  - no logging (none exists today).
- `src/lib/places/server.ts`: `getPlaceDetailsWithEnv(placeId: string, opts?: { hours: boolean })` passes `opts ?? { hours: false }` through.
- `src/lib/place-view-loader.ts`:
  ```ts
  export async function loadPlaceDetailsViews(i: { code; sessionId; cards; photo; hours: boolean }): Promise<{ view: PlaceView; hours: PlaceHours | null }[]>
  //   the existing body, with getPlaceDetailsWithEnv(card.placeId, { hours: i.hours }); hours = d.ok ? d.value.hours ?? null : null
  export async function loadPlaceViews(i: { code; sessionId; cards; photo }): Promise<PlaceView[]> {
    return (await loadPlaceDetailsViews({ ...i, hours: false })).map((x) => x.view);
  }
  ```
  - It keeps exactly one `getPlaceDetailsWithEnv(` call, the `d.ok ? d.value : null` expression and the `if (view.status === "unavailable") logEvent("places_details_failed")` line (existing privacy tests match them).
  - `toPlaceView` and `PlaceViewSchema` are unchanged: hours can't enter a `PlaceView`.
- Don't change `page.tsx` or the card route here (T10). The card route keeps calling `loadPlaceViews`.

## Files
- Modify: `src/lib/core/places.ts`, `src/lib/places/details.ts`, `src/lib/places/details.test.ts`, `src/lib/places/server.ts`, `src/lib/place-view-loader.ts`, `src/lib/core/place-view.test.ts`, `src/app/places-details-privacy.test.ts` (7 files: 4 code files with small edits plus 3 test files)

## Steps
1. Tests first (below), see them fail.
2. Implement in the order places.ts type → details.ts → server.ts → loader.
3. `npx vitest run src/lib/places/details.test.ts src/app/places-details-privacy.test.ts src/lib/core/place-view.test.ts`, then `npm test`, `npm run check`.

## Tests
`src/lib/places/details.test.ts`. Keep "AT21: details request" as is: it proves the default call still sends `DETAILS_FIELD_MASK`. Add:
- **"AT21: hours mask"**: `DETAILS_HOURS_FIELD_MASK === "id,displayName,addressComponents,rating,userRatingCount,priceLevel,priceRange,photos,currentOpeningHours,regularOpeningHours"`. `getPlaceDetails("ChIJabc", { apiKey: KEY, fetch }, { hours: true })` makes exactly 1 call with that mask. The URL is exactly `https://places.googleapis.com/v1/places/ChIJabc?languageCode=en` (no day, time or session data), with the same method, redirect, cache and no body as the default call. `JSON.stringify(init)` doesn't contain `2026`, `day` or `session`.
- **"AT20a: default mask unchanged"**: `getPlaceDetails("ChIJabc", o)` and `getPlaceDetails("ChIJabc", o, { hours: false })` both send `DETAILS_FIELD_MASK`, and `DETAILS_FIELD_MASK` still equals `id,displayName,addressComponents,rating,userRatingCount,priceLevel,priceRange,photos`.
- **"hours parsed when asked"**: a response with `regularOpeningHours: { periods: [{ open: { day: 5, hour: 17, minute: 0 }, close: { day: 6, hour: 2, minute: 0 } }] }` and no `currentOpeningHours`, called with `{ hours: true }` → `value.hours` deep-equals `{ current: null, regular: { periods: [{ open: { date: null, day: 5, minute: 1020, truncated: false }, close: { date: null, day: 6, minute: 120, truncated: false } }] } }`.
- **"AT19: no hours in the response"**: `{ hours: true }` with a response lacking both fields → `value.hours` equals `{ current: null, regular: null }`. Unreadable hours (`regularOpeningHours: { periods: "x" }`) → `regular: null`, and the rest of the details still parse (`value.name` set).
- **"hours not asked = not read"**: the same hours-bearing response with no opts → `"hours" in value === false`.
- **"no logging"**: after the hours tests, all console spies have zero calls.

`src/lib/core/place-view.test.ts`. Add:
- **"AT22: hours never reach a view"**: `toPlaceView(ref, { …details, hours: { current: null, regular: { periods: [] } } }, opts)` has no `hours` key, and `PlaceViewSchema.safeParse({ …validOkView, hours: {} }).success === false`.

`src/app/places-details-privacy.test.ts`. Keep every existing test, and add:
- **"AT21/AT23: the card route keeps today's mask"**: the route source calls `loadPlaceViews(` and contains neither `loadPlaceDetailsViews` nor `hours`. The loader's `loadPlaceViews` body contains `hours: false`.
- **"AT22: the loader never stores or exposes hours"**: the loader contains `d.ok ? d.value.hours ?? null : null` (or the equivalent written in the design), no `@/lib/db/` import (existing), and no `console.`/`logEvent(` beyond the one fixed event (existing count test).

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T09: Hours fields on results-row details fetches`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Calling `loadPlaceDetailsViews` from the results page (T10).
- `timeZone`/`utcOffsetMinutes`, `specialDays` or secondary hours (question 2 would add `timeZone` via a spec change).
- Any change to the photo route, Text Search or area lookups.

## Notes / blocked reason
