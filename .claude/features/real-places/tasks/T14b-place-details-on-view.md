# T14b: Place details on view: loader and card route

Feature: real-places
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T05 (`toPlaceView`, `photoSrc`, `PlaceView`), T07b (`getPlaceDetailsWithEnv`), T12 (`SessionView.pool`, `remaining`; `getPoolCards` from T10), T14 (`sealPhotoRefWithEnv`, `next.config.ts` headers)
Parallel group: G (with T13; disjoint files)
Covers: AT7 (card JSON), AT8 (card route gate), AT35 (server part), AT37 (nothing stored), AT41, AT44 (expired), AT48, AT54 (server counts), AT55 (server part); R26, R29, R33, R35, R40, R45, R46

## Goal
One server-only loader turns pool card refs into fresh `PlaceView`s (one Place Details request per card, in parallel, 3 s each, never stored), sealing photo and avatar refs into our own photo URLs and logging a fixed event for each card that couldn't load. A gated GET Route Handler `/s/[code]/card/[card]` returns one card's view as JSON, for the swipe screen's later cards and **Try again**.

## Context to read first
- `CLAUDE.md` ("Page and actions share one gate: loadSessionView"; cookie path; never log errors; never `'use cache'` per-person data)
- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md`
- `.claude/features/real-places/spec.md`: R29, R35, R40, R45, R46, A5, AT7, AT37, AT48, AT54, AT55
- `.claude/features/real-places/plan.md` → *Data layer* (`place-view-loader.ts`), *Actions and routes → Card route*, *Decisions* P14–P16
- `src/lib/session-view.ts` (T12), `src/lib/db/pool.ts` (T10 `getPoolCards`), `src/lib/core/place-view.ts` (T05), `src/lib/places/server.ts` (T07b, T14), `src/app/s/[code]/photo/[card]/route.ts` (T14: route style and headers), `src/app/places-photo-privacy.test.ts` (scan style)

## Design (copied from plan.md)
**`src/lib/place-view-loader.ts`** (`server-only`):
```ts
export async function loadPlaceViews(i: { code: string; sessionId: string; cards: readonly PoolCardRef[];
  photo: "card" | "row" | "none" }): Promise<PlaceView[]>;
```
- For each card, **in parallel**: `d = await getPlaceDetailsWithEnv(card.placeId)`; `view = toPlaceView(card, d.ok ? d.value : null, { photo: i.photo, photoUrl })` with `photoUrl = (size, ref) => { const t = sealPhotoRefWithEnv({ sessionId: i.sessionId, cardId: card.id, size, ref }); return t === null ? null : photoSrc(i.code, card.id, t); }`.
- `view.status === "unavailable"` → `logEvent("places_details_failed")` (once per card; covers fetch failures, no key and a nameless response; R33's fixed name, nothing else).
- Returns the views in `cards` order. Empty `cards` → `[]` with no Google request. Never throws for a Google failure (the client never throws); a programming error may throw.
- Never stores anything, never caches (no `'use cache'`, no module-level map), never logs the details, place ID or error.

**`src/app/s/[code]/card/[card]/route.ts`**: `export async function GET(_req: Request, ctx: RouteContext<"/s/[code]/card/[card]">)`:
1. `{ code, card } = await ctx.params`; `!isValidCode(code)` or `card` not a uuid → 404.
2. `state = await loadSessionView(code, { skipShare: true })`. Unless `state.view === "swipe" && state.pool && state.remaining.includes(card)` → 404. **No Google call on any path so far** (visitors get `join`/`full`, expired gets `expired`, a pending pool gets `waiting_pool` or `picks`, a fallen-back session has `pool: false`, results/waiting aren't `swipe`).
3. `[ref] = await getPoolCards(state.session.id, [card])`; none → 404.
4. `[view] = await loadPlaceViews({ code, sessionId: state.session.id, cards: [ref], photo: "card" })` → 200 with `JSON.stringify(view)` (an `unavailable` view is still 200: the client shows couldn't-load with the Maps link).
5. Any thrown error → 404, unread and unlogged.
6. Every response: `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`; 200 adds `Content-Type: application/json`. 404 bodies are empty. Export only `GET`; no caching config.

Why a Route Handler and not a Server Action (P14): Next dispatches a client's Server Actions one at a time, so a 3 s details fetch would hold up `recordSwipe` replies and their live-match pop-ups.

**`src/app/places-details-privacy.test.ts`** (new):
- "AT8 card route gate": in the card `route.ts`, `loadSessionView(` and the `state.view === "swipe"`, `state.pool` and `state.remaining.includes(` checks all appear before `loadPlaceViews(`; the file doesn't import `src/lib/places/details` or `google`.
- "AT37: details are never stored": `place-view-loader.ts` imports nothing from `src/lib/db/` and contains no `'use cache'`, `unstable_cache`, `new Map(` or `globalThis`; the card route contains no `insert`, `upsert`, `update(` or `rpc(`.
- "AT35/AT54: one details request per card": `place-view-loader.ts` calls `getPlaceDetailsWithEnv(` exactly once in its source (inside the per-card map), and the card route calls `loadPlaceViews(` exactly once with `cards: [ref]`.
- "AT7: the card JSON has no area data": the card route doesn't reference `area`, `bounds` or `areaText`.
- "AT55: every unavailable view logs the fixed event": in `place-view-loader.ts`, `logEvent("places_details_failed")` sits in the branch where the mapped view's `status === "unavailable"` (so no key, a failed fetch and a nameless response all log it), and the loader never throws on a failed fetch (it passes `null` to `toPlaceView`).
- "R33: fixed log only": `place-view-loader.ts`'s only `logEvent(` is `logEvent("places_details_failed")`; neither file contains `console.`.

## Files
- Create: `src/lib/place-view-loader.ts`, `src/app/s/[code]/card/[card]/route.ts`, `src/app/places-details-privacy.test.ts`

## Steps
1. Read the Next route docs. Write the privacy tests; see them fail.
2. Implement the loader and the route.
3. **Manual** (local Supabase + `npm run dev`):
   - (a) No key: a built session (8 `pool_cards`), creator cookie, view `swipe` → `curl -i --cookie … /s/<code>/card/<a remaining card id>` → 200 JSON `{"status":"unavailable", …, "label":"Restaurant", "mapsUrl":"https://www.google.com/maps/search/?api=1&query=…&query_place_id=…"}`; server log `[preferences] places_details_failed` once.
   - (b) Without the cookie → 404; a card id the creator already swiped (insert a swipe with psql) → 404; a card of another session → 404; `expires_at` in the past → 404; `pool_status 'fallback'` → 404. None logs anything.
   - (c) With a real key (only if the user provides one) and real place IDs → 200 `status "ok"` with name, rating, `photo.src` starting `/s/<code>/photo/` and no `googleusercontent` anywhere in the body.
4. `npm test`, `npm run check`, `npm run build`.

## Tests
- `src/app/places-details-privacy.test.ts`: the five cases above.
- The mapping itself (`toPlaceView`: AT32, AT55, AT41) and `wantedPlaceIds` (AT54) are unit-tested in T05; the details client (AT55 failure kinds) in T07b; the photo gate in T14.
- **Manual** (PR, M3/M5/M7): steps 3 (a)–(c).

## Done when
- [x] `npm run check` passes
- [x] `npm test` passes
- [x] `npm run build` passes, and the build output lists `/s/[code]/card/[card]` as a dynamic route
- [x] Manual checks 3 (a) and (b) give the stated results (record them in *Notes*; (c) only with a user-provided key)
- [x] One commit on the feature branch: `T14b: place details on view: loader and card route`
- [x] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Calling the loader from `page.tsx` and the client fetching (T17 swipe, T18 results).
- Any caching of details (forbidden, R29).

## Notes / blocked reason
- Implemented as designed; no deviations. `npm run check`, `npm test` (784 pass) and `npm run build` green; build lists `ƒ /s/[code]/card/[card]`.
- Manual checks 3(a)/(b) were not run by the implementer; the orchestrating session ran them on 2026-11-16 against local Supabase + `npm run dev` (no Google key), with two hand-built `built` sessions (8 `pool_cards` each), deleted afterwards:
  - (a) creator cookie, remaining card → 200 `application/json` `{"status":"unavailable","label":"Restaurant","mapsUrl":"https://www.google.com/maps/search/?api=1&query=Restaurant&query_place_id=…"}`; headers `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`, `Referrer-Policy: no-referrer`, `nosniff`; log `[preferences] places_details_failed` once.
  - (b) no cookie, another session's card, a non-uuid card, a card the creator already swiped, `pool_status 'fallback'`, and an expired session → each an empty 404 with nothing logged (a still-remaining card returned 200 as the control).
  - (c) not run: needs a real key (PR manual list M3/M5/M7).
