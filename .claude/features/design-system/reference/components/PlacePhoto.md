# PlacePhoto

A place's photo, from our own server, with the kind's emoji tile as its stand-in.

**You provide:** `src` (our own photo URL, or null), `emoji` and `art` (the kind's emoji and category) and `size` ("card" or "row").

- `size="card"` covers the card's art area (`object-fit: cover`). The card's rounded corners clip it.
- `size="row"` is a 56px square with `radius-tile`, also `object-fit: cover`.
- While the image loads, its box is `surface-sunken`, so nothing jumps.
- If `src` is null or the image fails, it shows the emoji on the `cat-<art>` gradient instead: about 96px on a card, 30px in a row. Nothing else changes and swiping still works.
- `alt=""`: the name sits right next to it, so the photo is decorative to a screen reader.
- The URL is always our own (`/s/<code>/photo/…`), never Google's, and it's loaded with no referrer. Never use an image optimiser or a Google-hosted URL.
