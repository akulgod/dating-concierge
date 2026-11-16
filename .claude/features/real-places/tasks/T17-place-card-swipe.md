# T17: Place card on the swipe screen (UI)

Feature: real-places
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T14 (photo route), T16 (page.tsx order); **precondition:** the refreshed design snapshot with a **place card** is committed (R41b). If it isn't, set `Status: blocked` ("waiting for design snapshot") and stop.
Parallel group: I
Covers: AT32, AT33 (UI part), AT35 (current + next only), AT36, AT39 (pop-up unchanged); R25–R28, R31

## Goal
Pool cards on the swipe screen render as the snapshot's place card:
- a photo from our photo route, falling back to the kind's emoji tile;
- the name and short area;
- the rating and price;
- an "Open in Google Maps" link with no referrer;
- Google's attribution.

Activity cards and the live-match pop-up are unchanged.

## Context to read first
- `CLAUDE.md` (Design system: tokens only, port the snapshot, never load `bundle.*`; guard rapid input with refs)
- `.claude/features/design-system/reference/` → the refreshed place card component doc and `bundle.css`/`bundle.js` reference for it; `brand-book.md`
- `.claude/features/real-places/tasks/T01-verify-google-terms.md` → *Hand-off → Attribution* (the exact required form)
- `.claude/features/real-places/spec.md`: R25–R28, R31, *Proposed copy → Card*, A4, A5, AT32, AT35, AT36
- `.claude/features/real-places/plan.md` → *UI* (Swipe row, `PlacePhoto`, Maps link, Attribution)
- `src/app/s/[code]/views/activity-card.tsx`, `views/swipe-deck.tsx`, `views/swipe.tsx`, `views/match-popup.tsx`, `views/swipe-privacy.test.ts`
- `src/lib/core/place-card.ts` (T05: `DeckCard`, `PlaceInfo`), `src/lib/db/pool.ts` (T10: `getPoolDeckCards`)

## Design (copied from plan.md)
- **Types:** `SwipeView`, `SwipeDeck` and `MatchPopup` take `DeckCard` (from `@/lib/core/place-card`) instead of `DeckActivity`; `DeckActivity` is assignable to it, so `getDeckActivities` callers are unchanged.
- **`views/place-photo.tsx`** (`"use client"`): `PlacePhoto({ src, kind, size }: { src: string | null; kind: PlaceKind; size: "card" | "row" })`.
  - Renders a plain `<img src={src} alt="" referrerPolicy="no-referrer" decoding="async" … />` (add `{/* eslint-disable-next-line @next/next/no-img-element -- photos come from our own gated route; next/image would fetch and cache server-side */}`).
  - `onError` → local state `failed` → renders the kind's emoji on its `categoryArt(kindArt(kind))` tile instead. `src === null` → the tile directly.
  - Sizes follow the snapshot: the card hero fills the art area; `size="row"` is the 56 px tile of the result row.
  - **Never `next/image`**, never a Google URL.
- **`views/place-card.tsx`**: `PlaceCard({ card }: { card: DeckCard & { place: PlaceInfo } })`, ported from the snapshot's place card:
  - the photo area: `PlacePhoto src={card.place.photo?.cardSrc ?? null} kind={card.place.kind} size="card"`;
  - `<h2 className="text-card-title">{card.title}</h2>`;
  - the short area (if any);
  - the rating text (if any), e.g. "4.5 ★ (1,203)";
  - the price: `<span aria-label={price.label}>{price.text}</span>` (if any);
  - `<a href={card.place.mapsUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Open in Google Maps</a>`;
  - the attribution per T01 (default: the text "Google Maps", and "Photo: " followed by the author name, linked to `authorUri` with the same `target`/`rel`/`referrerPolicy` when there's a photo and an author).

  Missing rating, price or area are left out (never "0"). Tokens only. No `className` prop.
- **`views/swipe-deck.tsx`**: where it renders `<ActivityCard activity={card} />` (current and next), render `card.place ? <PlaceCard card={card as …} /> : <ActivityCard activity={card} />`. Nothing else changes: still exactly the current card and the next one, the same refs/queue/pop-up logic. The Maps link must not start a drag: `onPointerDown` on the link calls `e.stopPropagation()`. A tap on the link must not record a swipe.
- **`views/match-popup.tsx`**: type change only. It still shows `activity.title` on the `categoryArt(activity.category)` tile with `activity.emoji`: the place name on its kind's emoji tile, **no photo** (R31, A4).
- **`src/app/places-privacy.test.ts`** (add):
  - "AT35: only current and next": `swipe-deck.tsx` renders card components only for `card` and `next` (count the `<PlaceCard`/`<ActivityCard` usages: 2 each);
  - "R26: no next/image or Google URL in views": no file under `src/app/s/[code]/views/` imports `next/image` or contains `googleusercontent` or `googleapis`;
  - "R31: the pop-up has no photo": `match-popup.tsx` doesn't contain `PlacePhoto` or `<img`.

## Files
- Create: `src/app/s/[code]/views/place-card.tsx`, `src/app/s/[code]/views/place-photo.tsx`
- Modify: `views/swipe-deck.tsx`, `views/swipe.tsx`, `views/match-popup.tsx`, `src/app/places-privacy.test.ts`

## Steps
1. Confirm the snapshot precondition. Read the place card component doc. Write the source tests; see them fail.
2. Implement the two components, then the deck switch.
3. **Manual** (M5, M6; `npm run dev`, real keys in `.env.local`, two browsers, a built pool):
   1. A card shows the photo, name, short area (no street), "4.5 ★ (1,203)"-style rating, price symbols with the screen-reader label (₹ on an Indian place, £ on a London one; a place with a price level but no currency from Google shows `$`), "Open in Google Maps", and the attribution. Check light and dark themes.
   2. Reload at card 3 → the network panel shows exactly two `/photo/` requests (cards 3 and 4), each `Cache-Control: private, no-store`; no request to any Google host.
   3. Block `*/photo/*` in devtools → the emoji tile shows, swiping and buttons still work, and the server log has `places_photo_failed` (if the request reached the server) or nothing (if blocked client-side).
   4. Tap "Open in Google Maps" → a new tab at the right place; devtools shows no `Referer` request header; the card didn't swipe.
   5. Browser 1 likes card 2, then browser 2 likes card 2 → browser 2's pop-up shows "It's a match!" with the place name on the emoji tile and no photo; browser 1 doesn't change.
4. `npm test`, `npm run check`, `npm run build`.

## Tests
- `src/app/places-privacy.test.ts`: the three cases under *Design*.
- The existing `swipe-privacy.test.ts`, `match-popup-copy.test.ts`, `swipe-deck-constants.test.ts` and `design-system-scan.test.ts` pass unchanged.
- **Manual:** steps 3.1–3.5 (PR, M5/M6).

## Done when
- [ ] The design-snapshot commit precedes this task's commit
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] One commit on the feature branch: `T17: place card on the swipe screen (UI)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Result rows and Swipe again (T18).
- Any change to the swipe queue, live-match logic or the photo route.

## Notes / blocked reason
