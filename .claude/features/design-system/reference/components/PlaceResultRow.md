# PlaceResultRow

One real place in a results list: a match after "You both said yes to:", or a near miss after "You were close on these:". It has two states: **ok** and **couldn't load**.

**You provide:** `view` (the fresh details for that place) and `photos` (true for match rows, false for near-miss rows). It renders an `<li>`, so put rows in a `<ul>` with a `space-3` gap, as with `ResultRow`. The strings below are fixed copy; the caller passes Google's data and never changes it.

**Frame (both states):** the same as `ResultRow`: `surface-sunken`, `radius-md`, `space-3` padding, flat (no shadow, no border), a 56px tile on the left and the text beside it, `space-4` apart. The row is Google's container: everything in an ok row comes from Google Maps.

**Ok:**
- **Tile:** match rows show a `PlacePhoto` at row size (56px, `radius-tile`). Near-miss rows show the kind's emoji (30px) on its `cat-<art>` gradient tile, never a photo. A match row with no photo, or a failed one, shows the emoji tile too.
- **Text, in order:**
  1. The name in `row-title`, `ink`.
  2. One line in `body-sm`, `ink-muted`: the short area, the rating ("4.5 ★ (1,203)") and the price ("₹₹", label "Price level 2 of 4"), joined by " · ", leaving out any that's missing.
  3. "Open in Google Maps", a `GoogleLink` in `body-sm`, `ink`.
  4. Match rows with a photo: the `PhotoCredit` without the avatar ("Photo: <author>" · "View photo"), in `body-sm`, `ink-muted`.
  5. `GoogleMapsText`: "Google Maps" in the `attribution` colour, last, on its own line.
- Rows use the text "Google Maps", never the logo: there isn't room for the logo's clear space.
- Near-miss rows have no photo and no photo credit, but still show "Google Maps".

**Couldn't load:**
- The kind's emoji tile, the kind's label ("Restaurant") in `row-title`, "Couldn't load details." in `body-sm`, `ink-muted`, and "Open in Google Maps".
- No Google attribution (no "Google Maps", no credit). Reloading the page tries again; there's no button.

**Rules:**
- Rows list places in pool order and never show who liked what. Near misses stay unattributed: "One of you liked each of these."
- The row itself is never tappable. Only its links are.
