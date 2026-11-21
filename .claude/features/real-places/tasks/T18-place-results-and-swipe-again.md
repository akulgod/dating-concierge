# T18: Place result rows and Swipe again (UI)

Feature: real-places
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T14b (`loadPlaceViews`), T15 (`StartButton` `fromCode`), T16b (`PlacePhoto`, `GoogleMapsText`, `PhotoCredit`, `GoogleLink`), T17 (page.tsx order); **precondition:** the refreshed design snapshot with a **place result row with a small photo** (and its couldn't-load row) is committed (R41b).
Parallel group: J
Covers: AT6 (results of a no-area session), AT35 (results photos), AT38, AT40 (UI), AT55 (row), AT56 (row attribution); R6, R27, R30, R32, R45–R47

## Goal
On results of a built pool, each listed place is fetched fresh (one details request per row) and shown as the snapshot's place result row:
- **match rows**: small photo (row size), name, area, rating, price, "Open in Google Maps", the text "Google Maps", and "Photo: <author>" (no avatar) with "View photo";
- **near-miss rows**: the kind's emoji tile, the same text and "Google Maps", no photo and no photo credit (A4);
- **couldn't-load rows**: kind tile, label, "Couldn't load details.", "Open in Google Maps", no attribution.

The header shows "Ideas around …" while the area is visible. "Swipe again" / "Start a new one" post the old code, so the server copies or re-resolves the area (R48) without a user-visible lookup error.

## Context to read first
- `CLAUDE.md` (Design system; results show only the overlap)
- `.claude/features/design-system/reference/` → the refreshed place result row doc; `components/ResultRow.md`
- `.claude/features/real-places/spec.md`: R6, R27, R30, R32, R45–R47, A4, A6, A9, A12, *Proposed copy → Result row, Couldn't load*, AT38, AT40, AT55, AT56
- `.claude/features/real-places/plan.md` → *UI* (Results row, attribution form, row states)
- `src/app/s/[code]/views/results.tsx`, `src/app/s/[code]/page.tsx`, `src/app/start-button.tsx` (T15), `views/place-photo.tsx` and `views/google-maps-attribution.tsx` (T16b), `views/async-swipe-copy.test.ts`, `views/swipe-privacy.test.ts`, `views/places-copy.test.ts` (T16)
- `src/lib/core/place-view.ts` (T05), `src/lib/place-view-loader.ts` (T14b), `src/lib/db/pool.ts` (`getPoolCards`)

## Design (copied from plan.md)
**`src/app/s/[code]/page.tsx`**, `results` case:
- When `state.pool`: `[mRefs, nRefs] = await Promise.all([getPoolCards(sid, matches), getPoolCards(sid, nearMisses)])`; `[mViews, nViews] = await Promise.all([loadPlaceViews({ code, sessionId: sid, cards: mRefs, photo: "row" }), loadPlaceViews({ code, sessionId: sid, cards: nRefs, photo: "none" })])`; render `<ResultsView code={code} matches={[]} nearMisses={[]} places={{ matches: mViews, nearMisses: nViews }} nudge={state.finishedLast} area={state.area} />`. (Near-misses only exist when there are no matches, so at most one list is non-empty.)
- Otherwise: today's `getActivitiesInCatalogueOrder(…)` path with `places={null}` and `area={state.area}`.
- Keep `nudge={state.finishedLast}`, `getActivitiesInCatalogueOrder(` and `state.results`; never `getDeckActivities(` in this case.

**`views/results.tsx`**:
- `ResultsView({ code, matches, nearMisses, places, nudge, area }: { code: string; matches: DeckActivity[]; nearMisses: DeckActivity[]; places: { matches: PlaceView[]; nearMisses: PlaceView[] } | null; nudge: boolean; area: string | null })`.
- "Has matches" = `places ? places.matches.length > 0 : matches.length > 0` (same for near-misses). Copy, nudge and buttons unchanged.
- Header: when `area` is set, `<p className="text-body text-ink-muted">Ideas around {area}</p>` right after the `ScreenHeader`.
- Rows: `places` → `<PlaceRows items={…} photos={true} />` for matches and `photos={false}` for near-misses; else today's `ActivityRows`, unchanged.
- `PlaceRow` (in `results.tsx`), ported from the snapshot's place result row:
  - Frame (both states) = `ResultRow`'s: an `<li>` with `bg-surface-sunken`, `rounded-md`, `space-3` padding, flat (no shadow, no border), a 56px tile on the left and the text beside it `space-4` apart; rows in a `<ul>` with a `space-3` gap. The row itself is never tappable; only its links are. The whole ok row is Google's container (R47 d).
  - `view.status === "unavailable"` → `PlacePhoto src={null}` tile, `<p className="text-row-title text-ink">{view.label}</p>`, `<p className="text-body-sm text-ink-muted">Couldn't load details.</p>`, `<GoogleLink href={view.mapsUrl}>Open in Google Maps</GoogleLink>`; **no** attribution (no `GoogleMapsText`, no `PhotoCredit`).
  - ok → tile: `{photos ? <PlacePhoto src={view.photo?.src ?? null} emoji={view.emoji} art={view.art} size="row" /> : <PlacePhoto src={null} … size="row" />}` (emoji tile, 30px emoji on `categoryArt`); then the text, **in this order** (snapshot `PlaceResultRow.md`):
    1. name, `text-row-title text-ink`;
    2. one `text-body-sm text-ink-muted` line: short area · rating ("4.5 ★ (1,203)") · price (`aria-label={view.price.label}`), joined by " · ", missing parts left out;
    3. `<GoogleLink href={view.mapsUrl}>Open in Google Maps</GoogleLink>` in `text-body-sm text-ink`;
    4. `{photos && view.photo && <PhotoCredit credit={view.photo.credit} viewUrl={view.photo.viewUrl} showAvatar={false} />}`;
    5. `<GoogleMapsText />`, last, on its own line (never the logo in rows).
  - Near-miss rows never render an `<img>` (the loader passed `photo: "none"`, so `view.photo` is null too).
- Both `StartButton`s get `fromCode={code}` (labels unchanged: "Start a new one" / "Swipe again").
- Update `views/places-copy.test.ts` "AT8/R6": `area={state.area}` now appears exactly **5** times in `page.tsx` (share, picks, waiting_pool, and the two results branches), or assert per case as you prefer, as long as join, full, expired, not_found, swipe and waiting get no area.

## Files
- Modify: `src/app/s/[code]/views/results.tsx`, `src/app/s/[code]/page.tsx`, `src/app/s/[code]/views/places-copy.test.ts`

## Steps
1. Confirm the snapshot precondition. Write or extend the tests; see them fail.
2. Implement.
3. **Manual** (M6; two browsers, real keys, a built pool):
   1. Both like places 3 and 6 → both see "You both said yes to:" with those two in pool order, each with a small photo (≤ 200 px, from `/photo/`), name, area, rating, price (the place's own currency symbol, `$` with none), "Open in Google Maps", "Google Maps", "Photo: <author>" (no avatar) and "View photo"; "Ideas around <area>" shows.
   2. Network panel on results with 2 matches → exactly 2 row `/photo/` requests (no avatars); no request to any Google host.
   3. Zero matches → "No perfect match this time.", near-miss rows with emoji tiles, fetched names and "Google Maps", **no** `/photo/` request, "Swipe again"; no round 2.
   4. psql: break one matched card's `place_id` → that row shows "Couldn't load details." and the Maps link; the other rows still show; the log has `places_details_failed` once per reload.
   5. "Swipe again" → a new start screen with the same "Ideas around <area>" (no lookup if the bounds are ≤ 20 days old).
   6. psql: set the old session's `pool_status = 'fallback'`, open its results (curated cards), tap "Swipe again" → a new places session with the same area.
   7. A no-area session (created with no key) → no area line; "Swipe again" → a new session with no area line.
4. `npm test`, `npm run check`, `npm run build`.

## Tests
`src/app/s/[code]/views/places-copy.test.ts` (add):
- "AT40: Swipe again posts the old code": `results.tsx` contains `fromCode={code}` twice.
- "AT38/A4/AT35: near-misses have no photos": `results.tsx` passes `photos={false}` for near-misses and `photos={true}` for matches; `PlacePhoto` with a non-null `src` and `PhotoCredit` render only behind `photos`; `page.tsx` calls `loadPlaceViews(` with `photo: "row"` for matches and `photo: "none"` for near-misses.
- "AT56: row attribution": `results.tsx` contains `<GoogleMapsText />`, `showAvatar={false}`, and no `GoogleMapsLogo`; in the ok branch `<GoogleMapsText />` comes after `<PhotoCredit` (it's last).
- "AT55: couldn't-load row": `results.tsx` contains `Couldn't load details.` (or `Couldn&apos;t …`), and the unavailable branch has no `GoogleMapsText` or `PhotoCredit`.
- "R6: results area line": `results.tsx` contains `Ideas around {area}`; `page.tsx` area count as updated above.
- The existing `async-swipe-copy.test.ts` (nudge lines), `swipe-privacy.test.ts` ("A1": `getActivitiesInCatalogueOrder(`, `state.results`, no `getDeckActivities(` in results) and `design-system-scan.test.ts` pass unchanged.

**Manual:** steps 3.1–3.7 (PR, M6).

## Done when
- [ ] The design-snapshot commit precedes this task's commit
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] One commit on the feature branch: `T18: place result rows and Swipe again (UI)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The server side of Swipe again (T11) and results computation (T06, T12). CLAUDE.md and spec history (T19).

## Notes / blocked reason
Implemented as designed. Manual checks 3.1-3.7 (M6) NOT run; left for the orchestrator. The "Couldn't" apostrophe is `&apos;` in JSX (lint rule); the test accepts both. Frame/line formatting duplicates place-card.tsx's price/rating line rather than sharing a helper (out of file list).

- Browser check by the orchestrating session, 2026-11-21 (Playwright, `npm run dev`, local Supabase, no Google key, 390×844; fixtures deleted afterwards). Landing: area field with help text; empty submit shows "Add a city or neighbourhood."; a typed area creates a session (curated, since there's no key). Places share/picks: "Ideas around Koregaon Park", the six places chips, "Pick 3 more". Swipe on a built pool: "1 of 8", couldn't-load cards with Try again on the top card only, Like through all 8, 7 card-route fetches for 8 cards (first two server-rendered), match pop-up. Results: 8 couldn't-load rows with Open in Google Maps. No page errors, and no browser request to any Google host. Found and fixed a results-screen crash (`GoogleLink`'s onPointerDown rendered from a Server Component); regression test `src/app/client-handlers.test.ts`. Not checked here: real Google content (photos, attribution, ratings), dark mode, and screen-reader output; those stay in the PR's manual list.
