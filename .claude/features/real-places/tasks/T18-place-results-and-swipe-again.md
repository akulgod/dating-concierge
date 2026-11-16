# T18: Place result rows and Swipe again (UI)

Feature: real-places
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T15 (`StartButton` `fromCode`), T17 (`PlacePhoto`, `DeckCard` in views); **precondition:** the refreshed design snapshot with a **place result row with a small photo** is committed (R41b).
Parallel group: J
Covers: AT6 (results of a no-area session), AT35 (results photos), AT38, AT40 (UI); R6, R27, R30, R32

## Goal
On results, matched places show the snapshot's place result row: small photo, name, area, rating, price, Maps link, attribution. Near-miss places use the kind's emoji tile. The header shows "Ideas around …" while the area is visible. "Swipe again" / "Start a new one" post the old code, so the server copies the area (or creates a no-area session) without a lookup.

## Context to read first
- `CLAUDE.md` (Design system; results show only the overlap)
- `.claude/features/design-system/reference/` → the refreshed place result row doc; `components/ResultRow.md`
- `.claude/features/real-places/tasks/T01-verify-google-terms.md` → *Hand-off → Attribution* (row photo form)
- `.claude/features/real-places/spec.md`: R6, R27, R30, R32, A4, A6, A9, AT38, AT40
- `.claude/features/real-places/plan.md` → *UI* (Results row)
- `src/app/s/[code]/views/results.tsx`, `src/app/s/[code]/page.tsx`, `src/app/start-button.tsx` (T15), `views/place-photo.tsx` and `views/place-card.tsx` (T17), `views/async-swipe-copy.test.ts`, `views/places-copy.test.ts` (T16)

## Design (copied from plan.md)
- **`views/results.tsx`**:
  - `ResultsView({ code, matches, nearMisses, nudge, area }: { code: string; matches: DeckCard[]; nearMisses: DeckCard[]; nudge: boolean; area: string | null })`.
  - Header: unchanged copy; when `area` is set, add `<p className="text-body text-ink-muted">Ideas around {area}</p>` right after the `ScreenHeader`.
  - Rows: `ActivityRows` renders each item as:
    - `item.place` and it's a **match** → `PlaceRow` with `PlacePhoto src={item.place.photo?.rowSrc ?? null} kind={item.place.kind} size="row"`, the name (`text-row-title`), the short area, rating and price (as on the card), the "Open in Google Maps" link (same `target`/`rel`/`referrerPolicy`) and the row attribution form from T01;
    - `item.place` and it's a **near-miss** → the same row with the kind's emoji tile instead of a photo (no `<img>`, no photo request, A4);
    - no `place` → today's activity row, unchanged.

    Pass a `photos: boolean` flag (`true` for matches, `false` for near-misses) from `ResultsView` to the row list.
  - Both `StartButton`s get `fromCode={code}` (labels unchanged: "Start a new one" / "Swipe again"). Everything else is unchanged (nudge, copy, order).
- **`src/app/s/[code]/page.tsx`**: the `results` case passes `area={state.area}` (keep `nudge={state.finishedLast}`). Lists are already in pool order from T12.
- Update `views/places-copy.test.ts` "AT8/R6": `area={state.area}` now appears exactly **4** times (share, picks, waiting_pool, results).

## Files
- Modify: `src/app/s/[code]/views/results.tsx`, `src/app/s/[code]/page.tsx`, `src/app/s/[code]/views/places-copy.test.ts`

## Steps
1. Confirm the snapshot precondition. Write or extend the tests; see them fail.
2. Implement.
3. **Manual** (M6; two browsers, real keys, a built pool):
   1. Both like places 3 and 6 → both see "You both said yes to:" with those two in pool order, each with a small photo (≤ 200 px, `?size=row`), name, area, rating, price (the card's own currency symbol, same as on its swipe card; `$` when it has none), Maps link and attribution; "Ideas around <area>" shows.
   2. The network panel on results with 2 matches (and no near-misses) → exactly 2 `/photo/` requests.
   3. Zero matches → "No perfect match this time.", near-miss rows with emoji tiles and **no** `/photo/` request, and "Swipe again". No round 2.
   4. "Swipe again" → a new start screen with the same "Ideas around <area>"; the server made no lookup (with a key: no new Text Search in Google Cloud metrics within the minute; with no key: the log shows nothing).
   5. With psql, set the old session's `pool_status = 'fallback'`, open its results (curated cards), tap "Swipe again" → a new places session with the same area.
   6. A no-area session (created with no key) → results show no area line; "Swipe again" → a new session with no area line.
4. `npm test`, `npm run check`, `npm run build`.

## Tests
`src/app/s/[code]/views/places-copy.test.ts` (add):
- "AT40: Swipe again posts the old code": `results.tsx` contains `fromCode={code}` twice.
- "AT38/A4: near-misses have no photos": `results.tsx` passes `photos={false}` (or the equivalent flag) for near-misses and `photos={true}` for matches. `PlacePhoto` is rendered only behind that flag.
- "R6: results area line": `results.tsx` contains `Ideas around {area}`; `page.tsx` has 4 `area={state.area}`.
- The existing `async-swipe-copy.test.ts` (nudge lines), `swipe-privacy.test.ts` ("A1: results use catalogue order": `getActivitiesInCatalogueOrder(` still present) and `design-system-scan.test.ts` pass unchanged.

**Manual:** steps 3.1–3.6 (PR, M6).

## Done when
- [ ] The design-snapshot commit precedes this task's commit
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] One commit on the feature branch: `T18: place result rows and Swipe again (UI)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The server side of Swipe again (T11) and results computation (T06, T12).
- CLAUDE.md and spec history (T19).

## Notes / blocked reason
