# Button

A full-width pill for the one or two actions a screen offers.

**You provide:** the label (`children`), and `variant`, `onClick` or `href`, plus `pending` with a `pendingLabel` while a server action runs.

- Use `primary` (the `brand` → `brand-end` gradient, `on-brand` text) for the single thing the screen wants you to do: "Start", "Start swiping", "Swipe again". Use one per screen, at the bottom of the column.
- Use `secondary` (outlined in `line-strong`, `ink` text) for everything else: "Copy link", "Share", "Start a new one".
- Use `danger` (outlined like `secondary`, with a 2px `danger` border and `danger` label text on the same transparent fill) only for an irreversible action: "Delete account". It never uses the brand gradient or a red fill. It's the confirming action of a confirmation screen, and the screen's way out ("Keep my account") is a `secondary` button beside it in the column. Where it starts the flow (the account page), it only opens that confirmation screen. `danger` passes on `surface` at 4.6:1 in light and 7.1:1 in dark, for both the label and the border.
- Labels are two or three words, verb first and in sentence case. While pending, swap the label for one ending in "…" ("Starting…"). Never use a spinner.
- Pass `href` to render a link that looks like the button (as `PrimaryLink` does today).
- It is always full width. Put it in a column, not beside another button.
- It shrinks to 0.95 when pressed. Disabled buttons drop to 50% opacity, so disable only while pending. This applies to all three variants.
