# ActionButton

The round Pass (✕) and Like (♥) buttons under the deck, for people who'd rather tap than swipe.

**You provide:** `kind` ("pass" or "like") and `onClick`. `SwipeDeck` already renders a pair, so use this on its own only when building a custom deck.

- Pass sits on the left and Like on the right, `space-10` apart, matching the swipe directions.
- Pass is `pass` (neutral grey), never red. Like is `like` (green).
- Each button is `size-action` (64px) round on `surface-raised` with `shadow-button`, and shrinks to 0.90 when pressed.
- The `aria-label` is "Pass" or "Like". Keep the glyph; don't add text under it.
