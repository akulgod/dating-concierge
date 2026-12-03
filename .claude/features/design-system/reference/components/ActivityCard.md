# ActivityCard

One catalogue activity as a full card: two-light category art with a big emoji on top, then the name, chip and blurb.

**You provide:** `title`, `emoji`, `category` and `blurb`, the fields of an `activities` row. The card fills its container, so give the container a height.

- Art: the category's `cat-<category>-from` light at the top-left and `-to` at the bottom-right over a 135° blend, with the emoji at about 96px. Unknown categories use `cat-neutral-*`.
- Body (`space-6` padding, `space-2` gap): the name in `card-title`, a `Chip`, the blurb in `body` `ink-muted`. One or two playful sentences.
- Frame: `surface-raised`, `radius-card` (32px), `shadow-card` (its inset ring holds the edge in dark mode).
- Content only. Swiping lives in `SwipeDeck`.
