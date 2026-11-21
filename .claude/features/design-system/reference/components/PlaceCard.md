# PlaceCard

One real place as a full-bleed card in the deck: the photo on top, then the name, the details and Google's credit. It has three states: **ok**, **loading** and **couldn't load**.

**You provide:** `base` (the kind's `label`, `emoji`, `art` and `mapsUrl`, always known), `view` (the fresh details, or null while they load), `onRetry` (on the top card only) and `retrying`. The card fills its container, so give the container a height. The strings below are fixed copy; the caller passes Google's data and never changes it.

**Frame (all states):** the same as `ActivityCard`: `surface-raised`, `radius-card`, `shadow-card` and a 1px `line` ring, with the art area on top (it grows, at least 120px tall) and the body below (`space-5` padding, `space-2` gap). The whole card is Google's container: on an ok card everything inside it comes from Google Maps, so nothing of ours (no chip, no blurb) sits inside it.

**Ok:**
- **Art:** a `PlacePhoto` at card size: the photo covers the art area. With no photo, or if it fails, the kind's emoji (about 96px) on its `cat-<art>` gradient, as on an activity card.
- **Logo over the photo:** when the card has a photo, a `GoogleMapsLogo` (outlined) sits in the art area's bottom-left corner, flush with the corner so its clear space puts the logo 10px from the left edge and 5px from the bottom. It's the bottom-left, not a top corner, because the YES and NOPE stamps use the top corners while dragging.
- **Body, in order:**
  1. The name in `card-title`, `ink`. Long names wrap; the art area shrinks to make room.
  2. One line in `body`, `ink-muted`: the short area, the rating and the price, joined by " · ". Leave out any that's missing. Never show 0.
     - Rating: "4.5 ★ (1,203)" (one decimal, the count with thousands separators).
     - Price: 1 to 4 of the place's currency symbol ("₹₹", "££"), or "$" to "$$$$" with no currency, with the screen-reader label "Price level 2 of 4".
  3. "Open in Google Maps", a `GoogleLink` in `body-sm`, `ink`, on its own line.
  4. With a photo: the `PhotoCredit` with the avatar ("Photo: <author>" · "View photo"), last, in `body-sm`, `ink-muted`.
  5. With no photo: the `GoogleMapsLogo` (plain), last, on its own row at the start. The row is pulled 10px to the start so the logo lines up with the text and its clear space falls inside the body's padding.
- Every ok card shows exactly one logo: outlined over the photo, or plain at the bottom of the body.

**Loading** (the details are still on their way, because someone swiped faster than the network):
- Art: the kind's emoji on its gradient.
- Body: the kind's label ("Restaurant") in `card-title`, then "Loading…" in `body-sm`, `ink-muted`, the status style.
- Nothing else: no logo, no credit, no link, no button.

**Couldn't load** (the details fetch failed, or there's no Google key):
- Art: the kind's emoji on its gradient.
- Body, in order: the kind's label in `card-title`; "Couldn't load this place right now." in `body-sm`, `ink-muted` (it's a status, not something the person did wrong, so not `danger`); a secondary **Try again** button (full width, disabled while `retrying`, label unchanged); and "Open in Google Maps" as on an ok card.
- No Google attribution at all (no logo, no "Google Maps", no credit), because no Google content is shown.
- The next card underneath never shows Try again: only the top card gets `onRetry`.

**Behaviour:**
- Like and Pass work in every state. A card that couldn't load is still swiped like any other.
- The links and Try again stop pointer-down from reaching the deck, so tapping them never starts a drag or records a swipe.
- The live-match pop-up shows the name from an ok card, or the kind's label otherwise, on the kind's emoji tile, with no photo.
