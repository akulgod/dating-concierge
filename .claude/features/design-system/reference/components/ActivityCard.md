# ActivityCard

One activity as a full-bleed card: category art on top, then the name, chip and blurb.

**You provide:** `title`, `emoji`, `category` and `blurb`, the same fields as an `activities` row. The card fills its container, so give the container a height.

- The art is the category gradient (`cat-<category>-from` → `-to`, top-left to bottom-right) with the emoji at about 96px. An unknown category falls back to a neutral gradient.
- The name is `card-title` in `ink`, and the blurb is `body` in `ink-muted`. Keep blurbs to one or two playful sentences.
- The card is `surface-raised` with `radius-card`, `shadow-card` and a 1px `line` ring.
- It shows content only. Swiping lives in `SwipeDeck`.
