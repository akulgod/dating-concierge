# Button

A full-width pill for the one or two actions a screen offers.

**You provide:** the label (`children`) and `variant`, plus `onClick` or `href`, and `pending` with a `pendingLabel` while a server action runs.

- `primary`: solid `brand` (cobalt) with `on-brand` text and `shadow-button`. The single thing the screen wants you to do ("Start", "Start swiping", "Swipe again"). One per screen, at the bottom of the column. Never the gradient.
- `secondary`: transparent with a 1.5px `line-strong` ring and `ink` text. Everything else ("Copy link", "Share", "Save to My Plans", "Try again").
- `danger`: transparent with a 2px `danger` ring and `danger` text, only for an irreversible action ("Delete account"), always on a confirmation screen beside a `secondary` way out ("Keep my account"). Never a red fill.
- Always full width and `size-button` (58px) tall, in a column, never side by side.
- Labels are two or three words, verb first, sentence case, in `button` type. While pending, the label ends in "…" ("Starting…") and the button drops to 60% opacity. Never a spinner. Disable only while pending.
- Pass `href` to render a link that looks like the button.
- Press: scales to 0.96 over `dur-press` on `ease-spring`, so it bounces back a little on release. No press scale with reduced motion.
- **Desktop:** same size and shape, never wider than `size-column`. A screen's trailing Buttons sit `space-8` under its content instead of at the bottom of the window; still stacked, in the same order.
