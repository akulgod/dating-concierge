# ResultRow

One catalogue activity in a results list: a match after "You both said yes to:", or a near miss after "You were close on these:".

**You provide:** `title`, `emoji`, `category` and `blurb`. It renders an `<li>`, so put rows in a `<ul class="td-rows">` (`space-3` gap).

- `surface-sunken`, `radius-md`, `space-3` padding, flat: no shadow, no border.
- A 56px art tile (`radius-tile`, the category's two-light art, the emoji at 30px), `space-4` from the text.
- The title in `row-title`, the blurb in `body-sm` `ink-muted`.
- Rows are never tappable and never show who liked what, or how many. Near misses are unattributed: "One of you liked each of these."
