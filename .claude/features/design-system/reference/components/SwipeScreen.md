# SwipeScreen

A session's swipe view as a whole: the counter, the deck of real places and activities, and the glass Pass and Like buttons. Drag, flick, tap or use the arrow keys.

- No header, no nav: inside a session the card is the whole screen.
- Only the caller's own deck and count. Nobody else's swipes appear.
- **Desktop:** the same column, centred, with no nav. The deck stays at most `size-deck` and 60vh tall and `size-column` wide, Pass and Like below. Mouse drag, a click on Pass or Like, and the left and right arrows all swipe. An arrow pressed with Alt, Ctrl, Meta or Shift never swipes, and a held arrow swipes once until it's released (every width).
- **Keyboard hint (desktop only):** one line, "← Pass · Like →", centred under the Pass and Like buttons, `space-5` below them (the deck's own rhythm). `caption` type in `ink-muted`; the arrows are plain text characters, not icons. It's text, not a control: not focusable, never a link or button, no hover state, and `aria-hidden="true"` (Pass and Like are already labelled, and the arrows are a visual cue for sighted keyboard users). Hidden with `display: none` below `breakpoint-desktop`, so the phone screen is unchanged. Static: it never animates, so reduced motion changes nothing. Its colours are tokens, so dark mode needs nothing extra. Never `like`, `pass` or `brand` colours: the buttons above already carry those meanings. It stays visible while the live-match pop-up is open (the keys are paused, the line isn't).
