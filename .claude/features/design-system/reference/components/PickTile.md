# PickTile

A selectable tile on the picks screen: tap it to say "I'm up for this kind of thing".

**You provide:** `emoji`, `label`, `selected` and `onToggle`, plus `disabled` while the form submits. The caller owns the label strings and the selection state, and puts the tiles in a grid: two columns on phones, three from 640px, `space-3` apart. Wrap them in `role="group"` with an `aria-label`.

- **Unselected:** `surface-sunken`, flat, with no border.
- **Selected:** `surface-raised` with a 2px `ink` ring and a ✓ badge (`ink` disc, `surface` tick) in the top-right corner. Selection reads three ways (surface, ring and ✓), never by colour alone.
- **Never the brand gradient.** The gradient stays reserved for the screen's primary button ("Continue"). The ring is `ink`, not `brand`, so selection can't be mistaken for the `focus` ring.
- **Emoji are tile art** (30px, top-left), an exception to "no emoji inside buttons", like the emoji on activity cards. Use one per tile.
- The label is `row-title` (17px bold). The tile is at least 88px tall, `radius-md`, shrinks to 0.95 when pressed and exposes `aria-pressed`.
