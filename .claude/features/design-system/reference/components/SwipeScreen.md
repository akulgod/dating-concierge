# SwipeScreen

A session's swipe view as a whole: the counter, the deck of real places and activities, and the glass Pass and Like buttons. Drag, flick, tap or use the arrow keys.

- No header, no nav: inside a session the card is the whole screen.
- Only the caller's own deck and count. Nobody else's swipes appear.
- **Desktop:** the same column, centred, with no nav. The deck stays at most `size-deck` and 60vh tall and `size-column` wide, Pass and Like below. Mouse drag, a click on Pass or Like, and the left and right arrows all swipe. No keyboard hint. An arrow pressed with Alt, Ctrl, Meta or Shift never swipes, and a held arrow swipes once until it's released (every width).
