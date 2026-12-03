# SwipeDeck

The core of the product: a stack of cards you drag, flick, tap or arrow-key through, one at a time.

**You provide:** `cards` (activities, or `{ id, place: { base, view, onRetry, retrying } }` for real places), plus `total` and `startIndex` for the counter when resuming. `onSwipe(card, liked)` saves each swipe; `onFinish` runs once the last card has gone. Give it a column at most `size-column` wide.

- **Physics (product rules, unchanged):** drag right to like, left to pass. A swipe commits past 100px, or on a flick faster than 0.5px/ms that has moved more than 30px. Otherwise the card springs back.
- **Tide motion:** the card follows the finger, tilts by drag ÷ 20 degrees and lifts to 102% while held. The next card waits at 95% and 80% opacity and grows towards full size as you drag. A short drag springs back over `dur-settle` on `ease-spring`. A committed card flies 600px off over `dur-fly` on `ease-out`, and the next one settles on the spring.
- **Stamps:** YES (top-left, `like`) and NOPE (top-right, `pass`) fade in with the drag and reach full opacity at the threshold: `stamp` type on a `surface-raised` pill with a 3px ring, tilted 12°. They follow the finger only; button and arrow-key swipes fly without one.
- The counter reads "3 of 8" in `caption` `ink-muted`, above the deck. The deck is at most `size-deck` tall and 60vh.
- Left and right arrows pass and like (not while typing in a field). Set `keyboard={false}` if two decks share a page.
- Reduced motion: cards advance instantly, with no lift or fly-away; the next card is already full size. A short drag eases back over 200ms on `ease-out`.
- Rapid taps and key presses are guarded with refs, so one card is never recorded twice. `onSwipe` fires once per card, the moment it commits; retries and ordering are the caller's job.
- Like and Pass work on a place card in every state (ok, loading, couldn't load). Links and Try again on a card never start a drag.
- Nobody sees anyone else's swipes: the deck shows only the caller's own cards and count.
