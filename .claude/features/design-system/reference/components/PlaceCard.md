# PlaceCard

One real place as a card in the deck: the photo, then the name, the details and Google's credit. Three states: **ok**, **loading** and **couldn't load**.

**You provide:** `base` (the kind's `label`, `emoji`, `art` and `mapsUrl`, always known), `view` (the fresh details, `{ status: "failed" }`, or null while loading), `onRetry` (top card only) and `retrying`. The card fills its container. The strings are fixed copy; the caller passes Google's data unchanged.

**Frame (all states):** like `ActivityCard`: `surface-raised`, `radius-card`, `shadow-card`, the art area on top (grows, at least 120px), the body below (`space-6` padding, `space-2` gap). On an ok card the whole card is Google's container: no chip, no blurb, nothing of ours inside it.

**Ok:**
1. Art: a `PlacePhoto` at card size, or the kind's emoji on its art.
2. The name in `card-title`. Long names wrap; the art shrinks.
3. One `body` `ink-muted` line: the short area, the rating ("4.5 ★ (1,203)") and the price ("₹₹", read as "Price level 2 of 4"), joined by " · ", leaving out any that's missing. Never 0.
4. "Open in Google Maps", a `GoogleLink` in `body-sm` `ink`.
5. With a photo: `PhotoCredit` with the avatar.
6. Always: `GoogleMapsLogo` (plain), last, pulled 10px left so its clear space sits inside the padding. Exactly one logo per ok card.

**Loading:** the kind's emoji on its art; the kind's label ("Bowling alley") in `card-title`; "Loading…" in `body-sm` `ink-muted`. Nothing of Google's.

**Couldn't load:** the emoji on its art; the label; "Couldn't load this place right now." in `body-sm` `ink-muted` (a status, not an error, so not `danger`); a `secondary` **Try again** (top card only, disabled while retrying, label unchanged); "Open in Google Maps". No Google attribution.

- Like and Pass work in every state. Links and Try again stop pointer-down, so they never start a drag.
- The live-match pop-up shows the name from an ok card, or the kind's label, on the kind's emoji tile, with no photo.
