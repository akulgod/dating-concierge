# Desktop landing: hero beside "How it works"

Status: draft <!-- draft → approved (user only) → building → shipped -->
Slug: desktop-landing
Build order: new; PR 2 of 3
Depends on: desktop-shell (breakpoint, `size-page`, `TopNav`, desktop actions, refreshed snapshot), plan-setup (`SetupLauncher` on `/`), bottom-nav (`LandingShell`).

## References
- Preview: `.claude/features/desktop-layout/preview/index.html`.
- Tide snapshot (`.claude/features/design-system/reference/`): `components/LandingScreen.md` *Desktop*; `brand-book.md` *Desktop*; `components/ResultRow.md` (the step rows are built like it).

## Decisions (owner, 2026-12-09)
- **D1** One responsive UI; below the breakpoint the landing page is pixel-identical to today.
- **D2** At desktop width (1024px and up), setup closed: hero in the start column, "How it works" in the end column, side by side, 864px in all. Desktop only.
- **D3** Explainer copy exactly as in `LandingScreen.md` (R3). Numbered text rows, no art.
- **D4** Buttons sit 32px under the content, centred at column width (desktop-shell).

## Summary
On a laptop or desktop, the home page shows today's hero ("Can't decide what to do?", Start, My Plans) beside a short "How it works" list of four steps: Create, Share, Swipe, Match. It tells a first-time visitor what the product does before they press Start. Phones are unchanged. Static copy only: no data, no personalisation, no new route.

## Problem & users
- **Creator-to-be on a computer** (anyone on `/`, signed in or not): after desktop-shell the landing page is a lone 400px column in a wide window, and nothing beyond "Can't decide what to do? Swipe it out." explains the product.
- **Phone users:** unchanged.

## Scope
**In scope**
- The two-column desktop landing page with setup closed, and its explainer.

**Out of scope** (this feature)
- Any phone change; the explainer on phones; art, images or illustrations for the steps; links or buttons in the explainer; a footer; SEO or marketing copy; any other screen.

**Later**
- A footer with Terms and Privacy links once those specs exist (D28).

## User stories
- As a creator-to-be on a laptop, I want the home page to tell me how it works, so I trust it enough to start a plan.

## Requirements
- **R1** At viewport widths below 1024px, the landing page must look and behave exactly as on `main`; the explainer is not visible and not in the accessibility tree.
- **R2** At 1024px and above, with setup closed, the landing page must show two top-level columns, each 400px wide, 64px apart, 864px in all, centred under the top bar and vertically centred on each other: the hero in the start column, the explainer in the end column. The row starts 48px under the bar (64px on tall windows, as on the phone). Nothing is pinned to the window's bottom.
- **R3** The hero must be today's hero unchanged: the morphing Tide mark, "Can't decide what to do?" as the only display heading, "Swipe it out." as the subtitle, then 32px below the "Start" button (the screen's only primary button) and the "My Plans" link under it, centred text.
- **R4** The explainer must be a section headed "How it works" (a level-2 heading) followed by an ordered list of exactly four steps, in this order and with this exact copy:
  1. **Create** · "Say who's coming, when and where. Takes a minute."
  2. **Share** · "Send the link. Friends join in their browser, no app or account."
  3. **Swipe** · "Everyone swipes their own deck, in their own time."
  4. **Match** · "See what most of you said yes to. Nobody sees who swiped what."
  Each step is a flat row as in `LandingScreen.md`, with its number in a tile hidden from assistive technology (the list's own numbering is read). No art, emoji, mark, gradient, link, button or animation.
- **R5** The reading and tab order must be: hero (heading, subtitle, Start, My Plans), then the explainer.
- **R6** Pressing "Start" must replace both columns with the setup's first step as a normal column, and hide the top bar, exactly as the phone does today; closing the setup must bring back both columns and the bar.
- **R7** The landing page must be the same for every visitor: signed in or out, any width; the explainer is static and the server never varies it.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| None new | – | – | – |

## Privacy & safety review
1. **No personal data:** static copy; nothing collected, shown or stored; no exception changed.
2. **Nobody sees anyone else's individual swipes:** the Match line says "Nobody sees who swiped what", which is true (matches only, no counts or names). It doesn't claim a match means everyone said yes: "most of you" stays true for groups of 4 to 6, where a match can include a pass.
3. **Results only after everyone finishes:** the copy doesn't promise anything about timing beyond today's behaviour ("in their own time").
4. **Unguessable links, fixed size:** unchanged. "No app or account" is true for guests (accounts are optional and never needed to join).
5. **Short retention:** nothing new.
6. **Server-only data access:** unchanged; no new route, action or fetch.
7. **Analytics:** no new event; the width is never sent (desktop-shell R3).

Abuse scenarios considered:
- **Overstated privacy promise** that could lead someone to say yes to something they'd hide from a specific person: the copy says only what holds for every group size (R4).
- **Harassment, stalking, catfishing, retaliation, locating someone:** static copy, no new surface.

## Acceptance tests
- **AT1** (R1) *Manual.* Given `main` and this branch, When `/` is opened at 375px and 1023px (signed in and out), Then screenshots match `main`, and the accessibility tree has no "How it works".
- **AT2** (R2) *Manual.* Given `/` at 1440 × 900px, When it renders, Then the hero and the explainer sit side by side, each 400px, 64px apart, centred under the top bar, vertically centred on each other, starting 48px under the bar.
- **AT3** (R2) *Manual.* Given `/` at 2560px, When it renders, Then the two columns are at most 864px in all and centred, aligned with the top bar's edges.
- **AT4** (R3) Given the landing page source, When the design-system scan runs, Then there is one primary button ("Start"), one display heading and the Tide mark only in the hero.
- **AT5** (R4) Given the landing page, When the explainer's text is read (source test), Then it has the heading "How it works" and the four steps with exactly the copy in R4, in order, as an ordered list, with the number tiles hidden from assistive technology and no link, button or image.
- **AT6** (R5) *Manual.* Given `/` at 1440px, When Tab is pressed from the top, Then focus goes "Swipe it out", the four tabs, "Start", "My Plans", and nothing in the explainer; a screen reader reads the hero before "How it works".
- **AT7** (R6) *Manual.* Given `/` at 1440px, When "Start" is pressed, Then the Who step shows as a column and neither the explainer nor the top bar is visible; When setup is closed, Then both columns and the bar return.
- **AT8** (R7) Given a signed-in and a signed-out request for `/`, When the HTML is compared, Then it's identical apart from per-request values.
- **AT9** (R2, R3) *Manual.* Given reduced motion on at 1440px, When `/` renders, Then the mark doesn't morph and the explainer doesn't animate; given a 1180px touch tablet, Then Start and My Plans work by touch.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1 | AT1 |
| R2 | AT2, AT3, AT9 |
| R3 | AT4, AT9 |
| R4 | AT5 |
| R5 | AT6 |
| R6 | AT7 |
| R7 | AT8 |

## Proposed copy
The explainer in R4 is the owner's copy (from `LandingScreen.md`); heading "How it works".

## Assumptions
None.

## Open questions
None.

## Conflicts with existing principles, docs and code
- None. The phone landing is unchanged; the explainer is the only desktop-only content the brand book allows.

## History
- 2026-12-09 draft written, split from the desktop-layout draft after the owner answered every open question.
