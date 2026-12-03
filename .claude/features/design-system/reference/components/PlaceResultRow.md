# PlaceResultRow

One real place in a results list: a match after "You both said yes to:", or a near miss after "You were close on these:". Two states: **ok** and **couldn't load**.

**You provide:** `view` (the fresh details, or `{ status: "failed" }`), `base` (the kind's `label`, `emoji`, `art` and `mapsUrl`) and `photos` (true for match rows, false for near-miss rows). It renders an `<li>` for a `td-rows` list.

**Frame:** like `ResultRow`: `surface-sunken`, `radius-md`, `space-3` padding, flat, a 56px tile and the text `space-4` apart. On an ok row the whole row is Google's container.

**Ok:**
- Tile: match rows show a `PlacePhoto` at row size; near-miss rows (and a match with no photo) show the kind's emoji on its art.
- Text: the name in `row-title`; one `body-sm` `ink-muted` line (area · rating · price); "Open in Google Maps" in `body-sm` `ink`; match rows with a photo add `PhotoCredit` without the avatar; last, `GoogleMapsText` on its own line.
- Rows use the words "Google Maps", never the logo: there's no room for its clear space. Near-miss rows still show the words.

**Couldn't load:** the emoji tile, the kind's label, "Couldn't load details." in `body-sm` `ink-muted`, and "Open in Google Maps". No Google attribution. Reloading tries again; no button.

- Rows list places in pool order and never show who liked what. The row itself is never tappable; only its links are.
