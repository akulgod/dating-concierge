# PickTile

A selectable tile on the picks screen: tap it to say "I'm up for this kind of thing".

**You provide:** `emoji`, `label`, `selected` and `onToggle`, plus `disabled` while the form submits. Put tiles in a `td-picks` grid (two columns on phones, three from 640px, `space-3` apart) wrapped in `role="group"` with an `aria-label`.

- Unselected: `surface-sunken`, flat.
- Selected: `surface-raised` with a 2px `ink` ring and a ✓ badge (an `ink` disc with a `surface` tick) at the top-right. Selection reads three ways (surface, ring, ✓), never by colour alone.
- Never cobalt or the gradient: the screen's only cobalt is its "Continue" button, and an `ink` ring can't be mistaken for the `focus` ring.
- The emoji is tile art (30px, top-left), one per tile. The label is `row-title`. At least 96px tall, `radius-md`, `aria-pressed`, press 0.96 on `ease-spring`.
