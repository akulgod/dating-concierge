# T17: Place card on the swipe screen: fetch on view, couldn't-load, Try again (UI)

Feature: real-places
Status: done
Model: sonnet
Depends on: T14b (`loadPlaceViews`, card route), T16 (page.tsx order), T16b (`PlacePhoto`, `GoogleMapsLogo`, `PhotoCredit`, `GoogleLink`); **precondition:** the refreshed design snapshot with the **place card and its couldn't-load state** is committed (R41b). If not, set `Status: blocked` ("waiting for design snapshot") and stop.
Parallel group: I
Covers: AT32, AT33 (UI part), AT35 (current + next only), AT36, AT39 (pop-up), AT54 (client part), AT55 (card, Try again, pop-up label), AT56 (card attribution); R25–R28, R31, R40, R45–R47

## Goal
Pool cards on the swipe screen show **fresh Google details**:
- the page's server render fetches the current and next card (`loadPlaceViews`, 2 requests);
- after each swipe the client fetches only the card after next from `/s/[code]/card/[card]` (1 request), keeping fetched views in memory so a card is never fetched twice per screen load;
- a card renders as the snapshot's place card (photo from our route, name, area, rating, price, "Open in Google Maps", logo, photo credit with avatar, "View photo"), or **couldn't load** (kind tile, label, message, **Try again**, Maps link, no attribution), or **loading** (kind tile, label, "Loading…");
- Like and Pass work in every state; the live-match pop-up shows the loaded name, or the kind's label.

Activity cards are unchanged.

## Context to read first
- `CLAUDE.md` (Design system; guard rapid input with refs; navigated-away pages stay in the DOM; never `console.error` place data)
- `.claude/features/design-system/reference/` → the refreshed place card doc (ok and couldn't-load states) and its `bundle.css`/`bundle.js` reference; `brand-book.md`
- `.claude/features/real-places/spec.md`: R25–R28, R31, R45–R47, A4, A5, A11, *Proposed copy → Card, Couldn't load*, AT32, AT35, AT36, AT39, AT54–AT56
- `.claude/features/real-places/plan.md` → *UI* (Swipe row, card states, attribution form), *Decisions* P14, P16, P17
- `src/app/s/[code]/page.tsx`, `views/swipe.tsx`, `views/swipe-deck.tsx`, `views/match-popup.tsx`, `views/activity-card.tsx`, `views/ui.tsx` (`SecondaryButton`), `views/swipe-privacy.test.ts`, `views/match-popup-copy.test.ts`
- `src/lib/core/place-view.ts` (T05: `PlaceView`, `PlaceCardBase`, `PlaceViewSchema`, `wantedPlaceIds`, `placeCardBase`, `placeDeckActivity`), `src/lib/place-view-loader.ts` (T14b), `src/lib/db/pool.ts` (`getPoolCards`), `views/google-maps-attribution.tsx` and `views/place-photo.tsx` (T16b)

## Design (copied from plan.md)
**`src/app/s/[code]/page.tsx`**, `swipe` case:
```tsx
case "swipe": {
  const startIndex = state.cards.length - state.remaining.length;
  if (state.pool) {
    const refs = await getPoolCards(state.session.id, state.remaining);
    const initial = await loadPlaceViews({ code, sessionId: state.session.id, cards: refs.slice(0, 2), photo: "card" });
    return (
      <SwipeView code={code} cards={refs.map(placeDeckActivity)} total={state.cards.length} startIndex={startIndex}
        round={state.round} places={{ bases: refs.map(placeCardBase), initial }} />
    );
  }
  const cards = await getDeckActivities(state.remaining);
  return <SwipeView code={code} cards={cards} total={state.cards.length} startIndex={startIndex} round={state.round} />;
}
```
(The last line stays byte-identical: `swipe-privacy.test.ts` pins it.)

**`views/use-place-views.ts`** (client hook; no `server-only` import):
```ts
export type PlaceDeck = { bases: readonly PlaceCardBase[]; initial: readonly PlaceView[] };
export function usePlaceViews(code: string, deck: PlaceDeck | undefined, cardIds: readonly string[], index: number): {
  viewOf(id: string): PlaceView | null;   // null = not loaded yet (loading state)
  isLoading(id: string): boolean;         // a request for this id is in flight
  retry(id: string): void;                // Try again: one request at a time per id
};
```
- `views` state seeded from `deck.initial` by id; a `viewsRef` mirrors it; `inFlight = useRef(new Set<string>())`; a `loading` state set (for `isLoading`); an `alive` ref cleared on unmount (late responses are dropped).
- `load(id)`: return if `!deck` or `inFlight.current.has(id)`; add to `inFlight` and `loading`; `fetch(\`/s/${encodeURIComponent(code)}/card/${encodeURIComponent(id)}\`, { cache: "no-store", credentials: "same-origin" })`; `res.ok` → `PlaceViewSchema.safeParse(await res.json())` and `data.id === id` → store it; anything else (non-200, bad JSON, schema mismatch, network error) → store `{ ...base, status: "unavailable" }` from `deck.bases`. Finally remove from `inFlight`/`loading`. **Never logs** (no `console.*`).
- `useEffect` on `[index]` (and `cardIds`): `have = new Set([...Object.keys(viewsRef.current), ...inFlight.current])`; `for (const id of wantedPlaceIds(cardIds, index, have)) load(id)`. With the server's two initial views this requests nothing on load and exactly the card after next after each swipe (AT54).
- `retry(id)` = `load(id)` (the `inFlight` check makes a double tap one request, AT55); a success replaces the unavailable view with the ok one.
- Views live only in this component's memory (P16): no storage, no module-level cache.

**`views/place-card.tsx`**: three named functions plus a switch, ported from the snapshot's place card; tokens only; no `className` prop:
```tsx
export function PlaceCard({ base, view, onRetry, retrying }: {
  base: PlaceCardBase; view: PlaceView | null; onRetry?: () => void; retrying: boolean });
function PlaceCardLoading({ base })      // PlacePhoto src={null} (kind tile), <h2 className="text-card-title">{base.label}</h2>, "Loading…"
function PlaceCardUnavailable({ base, onRetry, retrying })
// kind tile, <h2>{base.label}</h2>, <p>Couldn't load this place right now.</p>,
// {onRetry && <div onPointerDown={(e) => e.stopPropagation()}><SecondaryButton onClick={onRetry} disabled={retrying}>Try again</SecondaryButton></div>},
// <GoogleLink href={base.mapsUrl}>Open in Google Maps</GoogleLink>. NO GoogleMapsLogo / GoogleMapsText / PhotoCredit (R46).
function PlaceCardOk({ view })
// Frame = ActivityCard's (surface-raised, rounded-card, shadow-(--shadow-card), 1px line ring); the whole card is Google's container (R47 d):
//   nothing of ours (no chip, no blurb) inside an ok card.
// Art area (grows, min 120px): <PlacePhoto src={view.photo?.src ?? null} emoji={view.emoji} art={view.art} size="card" />.
//   NO logo in the art area (decided 2026-11-21: the outlined logo isn't used on cards).
// Body (space-5 padding, space-2 gap), in this order:
//   1. <h2 className="text-card-title text-ink">{view.name}</h2>   (long names wrap)
//   2. <p className="text-body text-ink-muted">: shortArea · rating "4.5 ★ (1,203)" · <span aria-label={view.price.label}>{view.price.text}</span>,
//      joined by " · ", leaving out any that's missing (never "0")
//   3. <p className="text-body-sm text-ink"><GoogleLink href={view.mapsUrl}>Open in Google Maps</GoogleLink></p>
//   4. {view.photo && <PhotoCredit credit={view.photo.credit} viewUrl={view.photo.viewUrl} showAvatar />}
//   5. ALWAYS, last: <div className="-ms-2.5"><GoogleMapsLogo /></div>   (plain logo, own row at the start, pulled 10px
//      to the start so the logo lines up with the text and its clear space falls inside the body padding).
//      Exactly one logo per ok card, photo or not; no `variant` prop exists.
```
Missing area, rating or price are left out (never "0").

**`views/swipe.tsx`**: `SwipeView` gains `places?: PlaceDeck` and passes it to `SwipeDeck`. Nothing else changes (round-2 note, `FinishSwiping`, key).

**`views/swipe-deck.tsx`**:
- Prop `places?: PlaceDeck`. `const pv = usePlaceViews(code, places, cardIds, index)` where `cardIds = useMemo(() => cards.map((c) => c.id), [cards])`.
- A local `CardFace({ card, interactive })`: `places ? <PlaceCard base={base(card.id)} view={pv.viewOf(card.id)} onRetry={interactive ? () => pv.retry(card.id) : undefined} retrying={pv.isLoading(card.id)} /> : <ActivityCard activity={card} />`.
- Replace the two `<ActivityCard activity={next} />` / `<ActivityCard activity={card} />` with `<CardFace card={next} interactive={false} />` and `<CardFace card={card} interactive />`. Still exactly the current card and the next one; the refs, queue, `commit`, drag and pop-up logic are unchanged, so Like/Pass work in every card state (A11).
- Pop-up: `popupCard` becomes `places && v?.status === "ok" ? { ...popupCard, title: v.name } : popupCard` with `v = pv.viewOf(popupCard.id)`; otherwise the title is the kind label from `placeDeckActivity` (R31, AT55). `MatchPopup` itself is unchanged (no photo).
- Google links and Try again stop pointer-down propagation, so they never start a drag or record a swipe.

**`src/app/s/[code]/views/place-card-privacy.test.ts`** (new): the source tests below.

## Files
- Create: `src/app/s/[code]/views/place-card.tsx`, `src/app/s/[code]/views/use-place-views.ts`, `src/app/s/[code]/views/place-card-privacy.test.ts`
- Modify: `src/app/s/[code]/views/swipe-deck.tsx`, `src/app/s/[code]/views/swipe.tsx`, `src/app/s/[code]/page.tsx`

(Six files, one of them a test; the hook and the card are separate so each stays small.)

## Steps
1. Confirm the snapshot precondition; read the place card doc. Write the source tests; see them fail.
2. Implement the hook, the card, the deck switch, `SwipeView` and the page case.
3. **Manual** (M5, M6; `npm run dev`, real keys in `.env.local`, two browsers, a built pool):
   1. A card shows the photo, name, short area (no street), "4.5 ★ (1,203)"-style rating, price symbols with the screen-reader label (₹ in India, £ in London, `$` with no currency), "Open in Google Maps", the plain Google Maps logo at the bottom of the card body, under the text (also on a card without a photo; grey in light, white in dark; never over the photo), "Photo: <author>" with the avatar, and "View photo". Light and dark themes.
   2. Reload at card 3 → no `/card/` request; `/photo/` requests only for cards 3 and 4 (and their avatars), each `Cache-Control: private, no-store`; no request to any Google host.
   3. Swipe card 3 → exactly one `/card/` request (card 5); card 4 shows without a new `/card/` request.
   4. psql: break the next card's `place_id` (e.g. `'ChIJdoesNotExist000000000'`) and reload → that card shows "Couldn't load this place right now.", **Try again** and "Open in Google Maps", no logo or credit; Like and Pass move on; a fast double tap on Try again → one `/card/` request; the server log has `places_details_failed`.
   5. Swipe faster than the network (devtools throttling "Slow 3G") → a card can show "Loading…" and can still be liked or passed.
   6. Tap "Open in Google Maps" → a new tab at the right place, no `Referer` header; the card didn't swipe.
   7. Browser 1 likes card 2, then browser 2 likes card 2 → browser 2's pop-up shows "It's a match!" with the place name on the emoji tile and no photo; with card 2's place ID broken (step 4) the pop-up shows the kind label; browser 1 doesn't change.
4. `npm test`, `npm run check`, `npm run build`.

## Tests
`src/app/s/[code]/views/place-card-privacy.test.ts` (source tests; read files like `async-swipe-copy.test.ts`):
- "AT35: only current and next": `swipe-deck.tsx` contains exactly two `<CardFace` usages, one with `card={next}` and one with `card={card}`; `<PlaceCard` and `<ActivityCard` appear only inside `CardFace`.
- "AT54: the client fetches only what wantedPlaceIds asks for": `use-place-views.ts` contains `wantedPlaceIds(`, `` `/card/` ``-style URL building, `cache: "no-store"` and `PlaceViewSchema`; it contains no `localStorage`, `sessionStorage` or `indexedDB`, and no `console.`.
- "AT55: Try again is single-flight": in `use-place-views.ts`, `inFlight.current.has(` appears before `fetch(` inside `load`.
- "AT55: couldn't-load copy": `place-card.tsx` contains `Couldn't load this place right now.` (or `Couldn&apos;t …`), `Try again` and `Open in Google Maps`.
- "AT56/R46: no attribution unless loaded": the source of `function PlaceCardUnavailable` and of `function PlaceCardLoading` (each up to the next top-level `function`) contains none of `GoogleMapsLogo`, `GoogleMapsText`, `PhotoCredit`; `function PlaceCardOk` contains `GoogleMapsLogo`, `PhotoCredit` and `showAvatar`.
- "AT56: one plain logo, last in the body": `place-card.tsx` contains exactly one `<GoogleMapsLogo />` (no props), no `variant` and no `Outline`; inside `function PlaceCardOk` it appears after `<PhotoCredit` and is not inside a `view.photo &&` / `view.photo ?` expression (the line holding it doesn't contain `view.photo`).
- "AT32: price label": `place-card.tsx` contains `aria-label={view.price.label}` (or equivalent from `price.label`).
- "AT39/R31: pop-up": `match-popup.tsx` doesn't contain `PlacePhoto` or `<img`; `swipe-deck.tsx` sets the pop-up title from `v.name` only when `status === "ok"`.
- "AT54/AT32: the page fetches current and next": `page.tsx` contains `loadPlaceViews(`, `refs.slice(0, 2)` and `photo: "card"`, and still contains `<SwipeView code={code} cards={cards} total={state.cards.length} startIndex={startIndex} round={state.round} />`.
- "AT33/R26: no next/image or Google host in views": no file under `src/app/s/[code]/views/` imports `next/image` or contains `googleusercontent`, `googleapis` or `gstatic`.
- The existing `swipe-privacy.test.ts`, `match-popup-copy.test.ts`, `swipe-deck-constants.test.ts` and `design-system-scan.test.ts` pass unchanged.

**Manual:** steps 3.1–3.7 (PR, M5/M6).

## Done when
- [x] The design-snapshot commit precedes this task's commit
- [x] `npm run check` passes
- [ ] `npm test` passes
- [x] `npm run build` passes
- [x] One commit on the feature branch: `T17: place card on the swipe screen: fetch on view, couldn't-load, Try again (UI)`
- [x] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Result rows and Swipe again (T18). Any change to the swipe queue, live-match logic, the card route or the photo route.

## Notes / blocked reason
- Implemented as designed. `npm run check`, `npm test` (818 pass) and `npm run build` green.
- Deviation: `CardFace` is a module-level component in `swipe-deck.tsx` taking `places` and `pv` as props (not defined inside `SwipeDeck`), so its identity is stable and photos don't remount on every drag render. The pop-up variable is `found`/`popupView`; the test pins that.
- Ok-card meta line keeps `price.label` as `aria-label` on a span (test pins `aria-label={price.label}`).
- Manual steps 3.1-3.7 (M5/M6) NOT run (no Docker/Supabase/browser here); left for the PR.

- Browser check by the orchestrating session, 2026-11-21 (Playwright, `npm run dev`, local Supabase, no Google key, 390×844; fixtures deleted afterwards). Landing: area field with help text; empty submit shows "Add a city or neighbourhood."; a typed area creates a session (curated, since there's no key). Places share/picks: "Ideas around Koregaon Park", the six places chips, "Pick 3 more". Swipe on a built pool: "1 of 8", couldn't-load cards with Try again on the top card only, Like through all 8, 7 card-route fetches for 8 cards (first two server-rendered), match pop-up. Results: 8 couldn't-load rows with Open in Google Maps. No page errors, and no browser request to any Google host. Found and fixed a results-screen crash (`GoogleLink`'s onPointerDown rendered from a Server Component); regression test `src/app/client-handlers.test.ts`. Not checked here: real Google content (photos, attribution, ratings), dark mode, and screen-reader output; those stay in the PR's manual list.
