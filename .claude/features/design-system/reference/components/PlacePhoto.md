# PlacePhoto

A place's photo from our own server, with the kind's emoji on its art as the stand-in.

**You provide:** `src` (our own photo URL, or null), `emoji` and `art` (the kind's emoji and category), and `size` ("card" or "row").

- `card` covers the card's art area; the card's corners clip it. `row` is a 56px square with `radius-tile`. Both `object-fit: cover`.
- While the image loads, its box is `surface-sunken`, so nothing jumps.
- With no `src`, or if the image fails, it shows the emoji (96px on a card, 30px in a row) on the category's two-light art. A failed photo stays failed for the page's life. Swiping still works.
- `alt=""`: the name is right next to it. Never glass, a gradient or text over a photo.
- The URL is always ours (`/s/<code>/photo/…`), loaded with no referrer; never an image optimiser or a Google URL.
