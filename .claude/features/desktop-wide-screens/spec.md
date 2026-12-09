# Desktop wide screens: two-column results and My Plans

Status: draft <!-- draft → approved (user only) → building → shipped -->
Slug: desktop-wide-screens
Build order: new; PR 3 of 3
Depends on: desktop-shell (breakpoint, `size-page`, `TopNav`, desktop actions, refreshed snapshot), planner and plan-swap ("Your plan", "Also a match", `SwappablePlan`), my-plans (`/account/plans`, Upcoming and Past).

## References
- Preview: `.claude/features/desktop-layout/preview/index.html`.
- Tide snapshot (`.claude/features/design-system/reference/`): `components/ResultsScreen.md` *Desktop*, `components/MyPlansScreen.md` (including *Desktop*), `brand-book.md` *Desktop*.

## Decisions (owner, 2026-12-09)
- **D1** One responsive UI; below the breakpoint both screens are pixel-identical to today.
- **D2** Results go two columns only if the first render has "Also a match" rows (and therefore "Your plan"). Decided once and never switched during swaps. Otherwise a column: results without a plan and the no-match screen stay columns.
- **D3** My Plans goes two columns only when both Upcoming and Past have plans. Otherwise today's column, with no new empty copy (replaces the desktop-layout draft's R14 and AT21, which showed an empty Upcoming column).
- **D4** Buttons sit 32px under the content, centred at column width, wide results included.

## Summary
On a laptop or desktop, results with a plan show "Your plan" beside "Also a match", so a swap is easy to follow, and My Plans shows Upcoming beside Past when both have plans. Every other state of both screens stays today's centred column. Phones are unchanged. Layout only: the same rows, buttons and information at every width.

## Problem & users
- **Creator and guests on results** (a places or curated session with "Your plan"): the plan and the leftover matches are stacked; on a wide screen, swapping a block means scrolling between them.
- **Account holder on My Plans:** Upcoming and Past are one long column; with both, there's room to show them side by side.

## Scope
**In scope**
- The two-column desktop results (plan beside "Also a match") under D2.
- The two-column desktop My Plans (Upcoming beside Past) under D3.

**Out of scope** (this feature)
- Any phone change; results without a plan as a grid; the no-match screen; Friends & groups, My interests, My account or any other screen going wide; new copy, including any empty-column text.

**Later**
- Results without a plan as a two-column grid of match rows.
- Wide Friends & groups and My account.

## User stories
- As a guest on a computer, I want my plan beside the other matches, so I can see what I'm swapping in.
- As an account holder on a computer, I want upcoming and past plans side by side.

## Requirements
**Both screens**
- **R1** Below 1024px, results and My Plans must look and behave exactly as on `main`, in every state.
- **R2** At 1024px and above, a two-column layout must be two top-aligned columns, each 400px wide, 64px apart, 864px in all, centred, under a header that is today's header as a centred 400px column, with the columns starting 32px below it. Rows, cards and buttons keep their phone width and content.
- **R3** At every width, the reading and tab order must be the same as on the phone: header, all of the start column, all of the end column, then the actions.

**Results**
- **R4** At 1024px and above, results must use two columns if and only if, as the page first renders, "Your plan" is shown and "Also a match" has at least one row. The start column holds "Your plan" (explanation line, blocks, swap lists, plan note); the end column holds "Also a match" (heading and rows).
- **R5** The layout chosen by R4 must not change while the page is open. Swaps move rows between the columns (a row swapped into a block leaves the end column; the row it replaced joins it). If a swap empties "Also a match", its heading goes as on the phone and the end column stays, empty, until a later swap fills it. Focus and the polite announcement behave as today.
- **R6** At 1024px and above, every other results state (matches without a plan, a plan with no "Also a match" rows, the no-match screen with near-misses) must be today's centred column.
- **R7** Results actions ("Save to My Plans", the nudge when shown, "Start a new one") must sit 32px under the taller column (or the content, in a column), centred at 400px, all secondary as today: no primary button on this screen.
- **R8** At every width, results must show the same matches, plan blocks and rows, with no counts, names or marks for unanimous matches, and the same photos and Google attribution on each row.

**My Plans**
- **R9** At 1024px and above, My Plans must use two columns if and only if both Upcoming and Past have at least one plan: Upcoming in the start column, Past in the end column, each with its heading and cards.
- **R10** When only one group has plans, that group must be a centred column as today; when there are no plans, today's empty state is a centred column with "Start a plan" 32px under the text. No empty column and no new empty text appear at any width.
- **R11** A card that opens (Invite's link box, the "Open here" confirmation, Show matches, Remove's confirmation) must grow downward in its own column and never move the other column.
- **R12** After an action empties one group (for example removing the last past plan), the page must render as a column on the next render. Invite, "Open here", Remove and Show matches behave as today; the load-failed state stays a column.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| None new | – | – | – |

## Privacy & safety review
1. **No personal data:** nothing new collected, shown or stored; no exception changed. My Plans shows only the holder's own plans, as today.
2. **Nobody sees anyone else's individual swipes:** results show the same matches with no counts, names or unanimous marks (R8). The two columns rearrange "Your plan" and "Also a match", both already shown to every participant. Which layout shows depends only on the plan and its leftover matches, which every participant already sees, so it reveals nothing more.
3. **Results only after everyone finishes:** results render only in the same view as today; nothing is shown earlier.
4. **Unguessable links, visitor sees only the occasion:** unchanged; no nav or account content on results.
5. **Short retention:** nothing new. Swaps stay in that tab's state only, never sent, stored or logged (plan-swap rules unchanged).
6. **Server-only data access:** unchanged; no new route, action or fetch, and no extra Place Details or photo request (rows are moved, not re-rendered by the server).
7. **Analytics:** no new event; the width is never sent (desktop-shell R3).

Abuse scenarios considered:
- **A wide layout inferring someone's pass** (for example, by which column a match lands in): columns follow the plan's fixed roles and swaps only, never votes or counts (R4, R8).
- **Shoulder-surfing My Plans on a shared screen:** same plans and details as the phone; nothing new is shown.
- **Harassment, stalking, catfishing, retaliation, locating someone:** no new surface.

## Acceptance tests
- **AT1** (R1) *Manual.* Given `main` and this branch, When results (plan with "Also a match", plan only, no plan, no match) and My Plans (both groups, one group, none, load failed) are opened at 375px and 1023px, Then screenshots match `main`.
- **AT2** (R2, R4) *Manual.* Given results with a 3-block plan and 2 "Also a match" rows at 1440px, When the page renders, Then the header is a centred 400px column, and 32px below it "Your plan" and "Also a match" are top-aligned 400px columns, 64px apart, 864px in all, centred.
- **AT3** (R4, R6) Given the results layout rule (unit test), When it's given a plan with 1 or more leftover matches, Then it chooses two columns; with a plan and 0 leftover, matches without a plan, or no match, Then it chooses a column.
- **AT4** (R5) *Manual.* Given AT2's results, When a block is tapped and an "Also a match" row is swapped in, Then that row moves to the start column, the replaced row joins the end column, focus and the announcement behave as today, and no request, storage or URL change happens (devtools).
- **AT5** (R5) *Manual.* Given results with a plan and exactly 1 "Also a match" row at 1440px, When that row is swapped in, Then the "Also a match" heading goes, the layout stays two columns with an empty end column, and swapping back restores the row and heading.
- **AT6** (R6, R7) *Manual.* Given results with matches but no plan, and the no-match screen with near-misses, at 1440px, When they render, Then each is a centred 400px column with its actions 32px under the content.
- **AT7** (R7) *Manual.* Given AT2's results, When the page renders, Then "Save to My Plans", the nudge (if shown) and "Start a new one" sit centred at 400px, 32px under the taller column, and none is a primary button.
- **AT8** (R3, R8) *Manual.* Given a group of 4 with matches and a plan, When results open for the same participant at 375px and 1440px, Then the same matches, blocks, rows, photos and attributions appear, with no counts, names or unanimous marks, and the accessibility trees have the same order.
- **AT9** (R9) *Manual.* Given a holder with 2 upcoming and 3 past plans at 1440px, When My Plans renders, Then Upcoming and Past are side by side, Upcoming first, under the centred header, with today's cards.
- **AT10** (R10) *Manual.* Given a holder with 0 upcoming and 3 past plans, then 2 upcoming and 0 past, then none, at 1440px, When My Plans renders, Then each is a centred column with no empty column or new text, and the empty state's "Start a plan" sits 32px under its text.
- **AT11** (R11) *Manual.* Given AT9's holder at 1440px, When Invite, "Open here", Show matches and Remove are opened on an upcoming card, Then that card grows downward and the Past column doesn't move; and the same for a past card.
- **AT12** (R12) *Manual.* Given a holder with 2 upcoming and 1 past plan at 1440px, When the past plan is removed, Then the page shows Upcoming as a centred column; "Open here" on an upcoming plan still moves the seat as today.
- **AT13** (R3) *Manual.* Given AT9's My Plans at 1440px, When Tab is pressed from the top, Then focus passes the top bar, the header, every Upcoming card, then every Past card.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1 | AT1 |
| R2 | AT2, AT9 |
| R3 | AT8, AT13 |
| R4 | AT2, AT3 |
| R5 | AT4, AT5 |
| R6 | AT3, AT6 |
| R7 | AT6, AT7 |
| R8 | AT8 |
| R9 | AT9 |
| R10 | AT10 |
| R11 | AT11 |
| R12 | AT12 |

## Proposed copy
None; no new text.

## Assumptions
None.

## Open questions
None.

## Conflicts with existing principles, docs and code
- None with the principles. `MyPlansScreen.md` and `ResultsScreen.md` *Desktop* already match D2 and D3.
- **Code:** "Also a match" is rendered inside `SwappablePlan` after the plan section, as siblings in the results column; the two-column form needs those two parts as separate columns without changing their order or the rows' move-by-state behaviour (plan-swap rules, `plan-swap-ui.test.ts`).

## History
- 2026-12-09 draft written, split from the desktop-layout draft after the owner answered every open question.
