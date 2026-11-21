# SwipeDeck

The core of the product: a stack of `ActivityCard`s you drag, flick, tap or arrow-key through, one at a time.

**You provide:** `cards` (the activities still to swipe), plus `total` and `startIndex` for the counter when resuming. `onSwipe(card, liked)` saves each swipe, and `onFinish` runs once the last card has gone. Give it a column at most `size-column` wide.

- Drag right to like and left to pass. A swipe commits past 100px, or on a flick faster than 0.5px/ms that has moved more than 30px. Otherwise the card springs back.
- The card tilts by the drag distance ÷ 20 degrees and flies 600px off-screen in 220ms ease-out.
- The YES (`like`) and NOPE (`pass`) stamps fade in with the drag and reach full opacity at the threshold. They're stickers on `surface-raised`, so they read on any card art.
- The next card waits underneath at 95% scale and 80% opacity. The counter reads "3 of 5" in `caption`.
- The left and right arrow keys pass and like. Set `keyboard={false}` if two decks share a page.
- With reduced motion, cards advance instantly with no fly-away. A short drag still eases back to the centre.
- Stamps appear only while dragging. Button and arrow-key swipes fly away without one.
- Rapid taps and key presses are guarded with refs, so one card can never be recorded twice.
- `onSwipe` fires once per card, the moment it commits. Retry and ordering of saves are the caller's job (the app queues them).
- In a places session each card is a `PlaceCard` instead of an `ActivityCard`, with the same frame, motion and stamps. Like and Pass work whatever state the card is in (ok, loading or couldn't load).
