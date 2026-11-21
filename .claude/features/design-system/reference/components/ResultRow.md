# ResultRow

One activity in a list: the matches after "You both said yes to:", or the near misses after "You were close on these:".

**You provide:** `title`, `emoji`, `category` and `blurb`. It renders an `<li>` by default, so put rows in a `<ul>` with a `space-3` gap.

- A row is `surface-sunken` with `radius-md` and is flat: no shadow and no border.
- The art tile is 56px with `radius-tile` and the category gradient.
- The title is `row-title` and the blurb is `body-sm` in `ink-muted`.
- Rows are never tappable and never show who liked what. Near misses are unattributed: "One of you liked each of these."
- Real places use `PlaceResultRow`, which keeps this frame.
