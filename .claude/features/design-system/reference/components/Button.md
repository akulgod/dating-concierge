# Button

A full-width pill for the one or two actions a screen offers.

**You provide:** the label (`children`), and `variant`, `onClick` or `href`, plus `pending` with a `pendingLabel` while a server action runs.

- Use `primary` (the `brand` → `brand-end` gradient, `on-brand` text) for the single thing the screen wants you to do: "Start", "Start swiping", "Swipe again". Use one per screen, at the bottom of the column.
- Use `secondary` (outlined in `line-strong`, `ink` text) for everything else: "Copy link", "Share", "Start a new one".
- Labels are two or three words, verb first and in sentence case. While pending, swap the label for one ending in "…" ("Starting…"). Never use a spinner.
- Pass `href` to render a link that looks like the button (as `PrimaryLink` does today).
- It is always full width. Put it in a column, not beside another button.
- It shrinks to 0.95 when pressed. Disabled buttons drop to 50% opacity, so disable only while pending.
