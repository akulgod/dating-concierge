# MyPlansScreen

My Plans (`/account/plans`) as a whole: the plans a signed-in person saved, split into **Upcoming** and **Past**, with the nav (Plans current).

- `ScreenHeader` "My Plans", the privacy line in `body-sm` `ink-muted`, the status line for notices, then one section per non-empty group: a `row-title` heading ("Upcoming", "Past") and a list of plan cards, `space-3` apart.
- **Plan card:** `surface-raised`, `radius-card`, `space-6` padding, flat (no `shadow-card`: that's for the deck). The plan's title in `row-title`, its area and status in `body-sm` `ink-muted`, then its `secondary` Buttons (Invite, Open, Remove) stacked full width. "Open here" is the primary Button inside its confirmation, so a list can hold more than one (one of Tide's two exceptions). Remove confirms with the `danger` Button beside a `secondary` Cancel.
- **Empty:** "No saved plans yet. …" in `body`, then the primary "Start a plan" at the bottom of the column.
- No counts, names or anything about the other people in a plan.

## Desktop

At `breakpoint-desktop` and wider, under `TopNav` (Plans current).

- **Header, centred, at `size-column` width:** title, privacy line and status line, exactly as on the phone.
- **Both groups have plans:** below the header, `space-8` down, two top-aligned columns, each `size-column` wide, `space-16` apart, `size-page` in all. **Upcoming** in the start column, **Past** in the end column, each with its heading and its cards. Cards keep their phone width and content; a card that opens (Invite's link box, Open's confirmation, Show matches, Remove's confirmation) grows downward in its own column and never pushes the other.
- **Only one group has plans:** that section is a centred column, as on the phone. There is no empty column and no new "nothing here" text: an empty group isn't shown at any width.
- **No plans at all:** the phone's empty state in a centred column, with "Start a plan" `space-8` under the text.
- **Reading order:** header, all of Upcoming, all of Past. Same as the phone.
- **After an action:** removing the last plan of one group turns the page into a column on the next render. That's a result of the action you took, not a swap, so it's allowed to move.
- Nothing appears only on hover; every Button stays full card width and `size-button` tall.
