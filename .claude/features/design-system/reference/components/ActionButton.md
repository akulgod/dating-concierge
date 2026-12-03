# ActionButton

The round glass Pass (✕) and Like (♥) buttons under the deck, for people who'd rather tap than swipe.

**You provide:** `kind` ("pass" or "like") and `onClick`. `SwipeDeck` already renders the pair; use this alone only for a custom deck.

- Pass on the left, Like on the right, `space-10` apart, matching the swipe directions.
- Each is `size-action` (68px) round, on `glass` with `blur-glass` and `shadow-float`, so it floats over whatever is behind it. With reduced transparency it's solid `surface-raised`.
- Pass is `pass` (neutral grey), never red. Like is `like` (green). The glyphs are text characters at 30px.
- The `aria-label` is "Pass" or "Like". Keep the glyph; don't add text under it.
- Press: 0.90 over `dur-press` on `ease-spring`.
