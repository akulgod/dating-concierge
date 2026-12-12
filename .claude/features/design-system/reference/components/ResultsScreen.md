# ResultsScreen

The results view when there's a match: the match reveal, the matches, and the next steps.

- `ScreenHeader` with `mark="match"` plays the one reveal. The title is "You both said yes to:" for a pair, "Your group said yes to:" for 3 to 6, "Your picks" solo.
- Matches only: `PlaceResultRow`s with photos and `ResultRow`s. No near misses on this screen, and no counts, names or marks for unanimous matches.
- No primary button: "Save to My Plans" and "Start a new one" are both `secondary`, so the matches stay the loudest thing on the screen.
- The no-match state is `NoMatchScreen`.

## Desktop

At `breakpoint-desktop` and wider, only when the results have "Your plan" **and** at least one "Also a match" row when the page first renders. Every other results state (matches without a plan, a plan with nothing left over, `NoMatchScreen`) is today's column, centred, with the actions `space-8` under the content.

- **Header, centred, at `size-column` width:** the summary line, the Tide mark with the reveal, the title, then "Ideas around <area>". Exactly the phone header.
- **Below it, `space-8` down, two top-aligned columns**, each `size-column` wide, `space-16` apart, `size-page` in all:
  - **Start: "Your plan"** with its explanation line, the blocks (block line, its row, or "Free time"), the swap lists that open under a block, and the plan note. Unchanged from the phone.
  - **End: "Also a match"** heading and its rows. Unchanged from the phone.
- **Swaps** move rows between the two columns: a row swapped into a block leaves the end column, and the one it replaced joins it. The layout is chosen once, from the plan as the page renders, and never switches while you swap: if a swap empties "Also a match", its heading goes as on the phone and the end column is simply empty until a later swap fills it. Focus and the polite announcement behave as today.
- **Actions, centred at `size-column` width,** `space-8` under the taller column: "Save to My Plans", the nudge when shown, and "Start a new one". All `secondary`, as on the phone: this screen still has no primary button.
- **Reading order:** header, "Your plan" (all of it), "Also a match", actions. Same as the phone.
- **Rows don't change:** `PlaceResultRow`s and `ResultRow`s at `size-column` width, with their photos and Google credits exactly as on the phone. No counts, names or marks for unanimous matches, at any width.
