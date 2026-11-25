# Plan swap: tap a block to swap what's in it

Status: building <!-- draft → approved (user only) → building → shipped -->
Slug: plan-swap
Build order: new (GitHub issue #16; after the planner)
Depends on: planner (shipped; GitHub #15, the "#3" the issue names, **Assumption A1**): "Your plan" on results, `splitWindow`, `fillBlocks`, `blockLabel`, the fixed roles, the opening-hours check and its plan day; real-places (place rows, Place Details fetched on every results view); plan-setup (time window, groups of 1 to 6, 70% match rule); core-loop, async-swipe, live-match. Not built and not used: GitHub #9 ("update the plan as invitees change their interest profiles") and any per-person interest profile in a session.

## Summary
On the results screen, each block of "Your plan" (each step of an untimed plan) becomes a tile. Tapping a tile lists what can go in that block instead: the session's other matches that aren't in the plan ("Also a match") and that fit the block's opening hours, plus "Free time" in a timed plan. Picking one swaps it in. The match it replaced goes back to "Also a match", and the block's label follows the new match's role.
- **Personal and unstored** (D3): a swap changes only the swapper's own screen, in that tab. It sends nothing to the server, stores nothing, and a reload shows the generated plan again.
- **Matches only** (D2): near-misses, cards nobody matched, unswiped cards and new Google or catalogue cards are never offered, so nothing about individual swipes leaks.
- **No promise of updates** (D1): the issue's line "based on your interests, and we'll change it based on how your invitees change their interest profiles" is not shown. The plan isn't built from interests, sessions have no invitee profiles, and #9 isn't built. An honest line replaces it (*Proposed copy*).

The issue holds two features: plan tiles with swapping (this spec) and updating the plan from invitees' profiles (#9, *Later*).

## Problem & users
- **Creator / guest (pairs and groups of 3 to 6):** the planner put the restaurant at 7 PM and left the arcade under "Also a match". They'd rather do the arcade first. Today the plan is fixed and nothing can be moved.
- **Solo creator (N = 1):** same, with their own likes.
- **Visitor:** sees nothing new (join, full, expired, not-found unchanged).
- **Account holder:** no change; accounts and My interests stay out of sessions (planner D2).

## Scope
**In scope**
- Each timed block (Free time blocks included) and each untimed step shown as a tappable tile.
- An options list per tile: unplaced matches that fit the block, plus "Free time" for a filled timed block.
- Swapping in the browser only, with "Also a match" updated, labels recomputed and the one-meal rule kept.
- An honest explanation line for the plan (replacing the issue's proposed promise).
- Pairs, groups, solo; places sessions (built pool) and curated sessions (including round 2 and after a places fallback); timed plans with or without a stored day, and untimed plans.

**Out of scope** (this feature)
- Showing the issue's "we'll change it as your invitees change their interest profiles" promise, or anything implying the plan updates on its own (D1, #9).
- Shared swaps (one person's swap changing what others see), storing swaps, a saved or shared plan.
- Offering anything that isn't a match: near-misses, cards below the match threshold, unswiped or unseen cards, other catalogue activities, new Google searches (D2).
- Moving a planned match from one block to another, reordering blocks, adding or removing blocks, changing block times.
- Changing the time window, the day or any setup answer from results.
- Showing opening hours, "closed then", or why a match isn't offered for a block.
- A "Reset plan" button (a reload resets; A3).
- Any new request to our server, OpenAI or Google when swapping.
- Any change to which plan is generated (planner rules unchanged).

**Later**
- #9: update the plan from invitees' interest profiles, if a spec justifies such profiles in a session (needs principle 1 review; sessions are anonymous today).
- Moving a planned match to another block (exchange), reordering.
- Shared plan edits for the group, saved plans (My Plans, #6), sharing the plan.
- "Pick one for us" for a block.

## User stories
- As a guest, I want to tap the 7 PM block and put the arcade there instead of the restaurant, so the plan fits what I feel like.
- As a group member, I want to swap a block without changing anyone else's screen, so nobody overrides anyone.
- As anyone, I want the options to be only things we all matched on, so nobody learns what I passed on.
- As a creator, I don't want to be offered a museum for 10 PM if it's closed then.
- As anyone, I want to clear a block to Free time if I'd rather keep it open.

## Decisions (user, 2026-11-25)
- **D1 Copy (Q1 option a):** a plain explanation line now ("Made from what you both said yes to. Tap a block to swap it. Swaps are just on your screen.", with group and solo wording). The issue's interests and invitee-profiles promise isn't shown. It waits for #9 and that spec's privacy review.
- **D2 Options (Q2 option a):** the matches under "Also a match" that fit the block (hours, meal rule), plus "Free time" for a filled timed block. Nothing that isn't a match is ever offered. Moving a planned match to another block is *Later*.
- **D3 Visibility (Q3 option a):** a swap shows only on the swapper's screen, in that tab. It's never stored or sent, and a reload shows the generated plan.
- **D4 Design (Q4 option a):** today's plan blocks made tappable, with an inline list of option buttons under the tile. Existing components only, no design-snapshot change.
- **D5 Roles (Q5 option a):** any fitting match can go in any block. The label follows the new match's role at the block's start, and the plan still holds at most one meal.

## Requirements

**Where swapping is available**
- **R1** Every participant (creator, guest, solo creator) can swap blocks on the results screen whenever it shows "Your plan" (planner R1). No other screen, and no visitor, gets tiles or options. Where the planner shows no plan (planner R2), results are unchanged and nothing can be swapped.
- **R2** Each block of a timed plan (including Free time blocks) and each step of an untimed plan is one tile: its time or step line, its label, and its row (or the Free time sub-line), as the planner shows them today. A tile with at least one option (R3) is a button; tapping it opens its options under the tile. At most one tile's options are open at a time; opening another closes the first. Tapping the open tile again, or "Keep this", closes the options with no change.

**What's offered**
- **R3** A tile's options are, in this order:
  - every match currently under "Also a match" that fits the block (R4) and passes the meal rule (R5), in results order;
  - then "Free time", only in a timed plan and only when the block holds a match.
  Nothing else is ever offered: no near-miss, no card below the match threshold, no unswiped or unseen card, no catalogue activity or Google place that isn't one of the session's matches, and no count, name or mark of who liked what.
- **R4** A match **fits** a block by the planner's rule (planner R8, R16, R17), using the same view's hours result that built the plan:
  - a curated card always fits;
  - a place with unknown hours (failed fetch, no hours for the plan day, unreadable, or no stored day) fits;
  - a place fits when it's open for the whole block on the plan day.
  In an untimed plan every match fits. A match that doesn't fit isn't listed for that block, with no reason shown.
- **R5** **One meal.** After any swap the plan holds at most one *meal* match (planner R7). A meal match is offered for a block only if no other block holds a meal; swapping one meal for another in the same block is allowed.
- **R6** A tile with no options (R3 gives none) isn't a button, and shows no swap control. When no tile in the plan has options, the plan looks exactly as today apart from the explanation line (R13).

**Swapping**
- **R7** Choosing option M for a block that holds X (or Free time):
  - the block now holds M, with its row as already loaded on this screen (R10);
  - its label is recomputed from M's role and the block's start time (planner *Fixed rules*; untimed steps use their nominal start time, planner R12), and its time line or step number is unchanged;
  - X, if any, goes back to "Also a match"; M leaves it;
  - "Free time" empties the block: it shows "Free time" and the Free time sub-line.
  The options close and focus returns to the tile.
- **R8** After every swap:
  - every match still appears exactly once on the screen (planner R11);
  - "Also a match" lists its matches in results order, and its heading is absent when it's empty and back when it isn't;
  - the plan stays visible even if every block becomes Free time (planner R2's "no plan" case applies only to the generated plan);
  - the plan note is unchanged (it describes the hours check, not the choice).
- **R9** Swaps are unlimited and each one works on the current screen. Swapping the replaced match back into its block restores the earlier state.

**Personal, unstored, no requests (D3)**
- **R10** A swap makes no request to our server, OpenAI or Google: no new Place Details, photo or card-route fetch, no Server Action, no navigation. A place row moves in the state it was loaded in (photo, couldn't-load row, attribution).
- **R11** A swap changes only the swapper's screen in that browser tab. It is never sent to the server, stored (database, cookie, `localStorage`, `sessionStorage`, URL, history state, page title) or shown to another participant. A reload, a new visit or another device shows the generated plan (planner R20). Other participants' screens never change because of it.
- **R12** Nothing about swaps is logged, counted or sent to analytics. No new `logEvent` name, analytics event or prop is added.

**Inputs and hours**
- **R13** The plan section carries an explanation line saying the plan is made from the group's matches (solo: your likes) and that swaps are only on this screen (*Proposed copy*). The screen must not say or imply that the plan is based on anyone's personal or account interests, or that it will change when others change their interests or profiles (D1).
- **R14** The options for every tile depend only on the planner's inputs (planner R6): the time window, the matches in results order, their fixed roles, the stored day and that view's opening-hours results. Two views with identical inputs offer identical options, whatever the swipes behind the matches.
- **R15** The browser receives, for each block, only which matches fit it and each match's role (enough to apply R3 to R7). It never receives opening hours, periods, open or close times, or a reason a match doesn't fit (amends planner R18; planner V3 terms item applies, see *Privacy & safety review*).

**Compatibility and accessibility**
- **R16** Without JavaScript, or before the page becomes interactive, the plan shows as the planner shows it today, with every match once and no options.
- **R17** Each tile with options is a button whose accessible name reads its time or step line and its current content. Its options are a list of buttons, each named by the match's title (or "Free time"), plus "Keep this". Escape closes the options and returns focus to the tile. After a swap, the change is announced politely ("<line> is now <title>", *Proposed copy*). The plan stays an ordered list (planner R26). Tiles and options use design-system tokens and existing components, with no design-snapshot change (D4, A2).
- **R18** Everything else is unchanged: live match (pairs), round 2, group counts, near-miss and zero-match screens, Swipe again (which pre-fills from setup, never from swaps), the nudge, the summary line, the plan's generation rules and its field masks.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Matches (existing) | derived from everyone's swipes | participants, on results | deleted with the session |
| Generated plan (existing) | computed on each results view | participants, on results | never stored (planner R22) |
| Per-block fit (which matches fit which block) and each match's role | computed on the server from the planner inputs, including that view's opening hours | that participant's browser, for that page | in page memory only; gone on reload or close (R11, R15) |
| A participant's swaps | that participant's taps | that participant, in that tab | in page memory only; never sent or stored (R11) |
| Opening hours (existing) | Google Place Details, per results view | nobody; server memory for that response | never stored, cached or sent to the browser (planner R18, R15 here) |

Not collected or used: names, accounts, My interests, picks, free text, queries, like counts, near-misses (with matches), unmatched cards, who swapped what.

## Privacy & safety review
1. **No personal data:** complies. Nothing new is collected or stored. Swaps stay in the swapper's tab. The issue's "interest profiles" don't exist in sessions; adding them would need its own spec and a principle 1 justification (#9, *Later*).
2. **Nobody sees anyone else's individual swipes:** complies, because options are matches only (R3, D2). Every option is already on screen under "Also a match", so offering it reveals nothing new.
   - Offering near-misses when there are matches would break this. Today near-misses appear only when nothing matched (principle 2's "unattributed near-misses when there's no match"). They are the top-liked non-matches, so in a pair a near-miss you passed tells you the other person liked it. Ruled out (R3).
   - Offering non-matches or unseen cards would also leak. A card from someone else's deck shows what their picks produced, and offering cards someone passed on puts pressure on a "no". Ruled out.
   - Options never depend on counts or who liked (R14). In groups of 4 to 6 a match can include someone's pass, as today, and nobody learns who.
3. **Results only after everyone finishes:** complies. Tiles exist only on results (R1). The live-match, round 2 and group counts exceptions are unchanged (R18).
4. **Unguessable links, fixed session size:** complies; joining is unchanged and visitors see no plan or tiles (R1).
5. **Short retention:** complies. Nothing is stored (R11). Opening hours are still used for one response and never sent to the browser. Only which matches fit which block reaches the browser (R15).
   - **Conflict to note (terms, not a principle):** this is one more use of Google opening hours to arrange places without showing them. The user accepted that use as a risk for the planner (principle 5, *Open breaches and risks*, ToS §3.2.3(c), planner V3, 2026-11-24). Offering per-block options extends it. Recorded as V1 for the user to confirm it falls under the same acceptance.
6. **Server-only data access:** complies. Swapping makes no request (R10). The browser gets the fit table inside the results page it already loads, never Supabase or Google data beyond today's rows.
7. **Cookieless, URL-masked analytics:** complies; no events, props or URLs (R12).

Abuse scenarios considered:
- **Inferring individual swipes:** options are only matches already shown, and they depend on no count or participant input (R3, R14). AT10 checks this with unanimous vs one-pass groups.
- **Pressure or retaliation:** swaps are personal (R11), so nobody can override the group's plan or tell who changed what. Nobody can push a card someone passed on, because only matches are offered. A screenshot of a swapped plan can be shared outside the app. That's the same as today's results.
- **Stalking or locating someone:** no new data. The plan day, area, time and venues are visible to participants exactly as in the planner, and swaps add no data.
- **Misleading promises:** the issue's copy would promise updates from "invitees' interest profiles" that don't exist. Showing it would mislead people about what's collected about them. Not shown (R13, D1).
- **Catfishing, fake profiles, sharing someone's data:** don't apply; there are no profiles and no personal data.
- **Unsafe suggestions:** a closed place isn't offered for a block it's closed in (R4). Places with unknown hours, and curated cards, are offered as today's planner places them, under the unchanged note to check before going.

## Acceptance tests
**Happy path**
- **AT1** (R1, R2, R3, R7, R8) Given a pair places session "Night out" (7 PM – 1 AM, stored day) with matches restaurant, arcade, bar, cafe, museum in results order, all open all evening except the museum, which is open 10 AM – 11 PM, and the generated plan 7:00 Dinner (restaurant), 8:30 Something fun (arcade), 10:00 Drinks (bar), 11:30 Coffee & sweets (cafe) with the museum under "Also a match", When the creator taps the 8:30 tile, Then the options are the museum, then "Free time", then "Keep this". When they pick the museum, Then 8:30 shows "8:30 PM – 10 PM · Something fun" with the museum row, the arcade is under "Also a match" and the museum isn't, and each of the 5 matches appears exactly once.
- **AT2** (R3, R7) Given AT1's plan, When the 10:00 tile is tapped, Then the cafe (placed at 11:30) isn't offered. Given a plan with 10:00 Drinks (bar) and a museum under "Also a match" that's open then, When the museum is picked for 10:00, Then the label changes from "Drinks" to "Something fun" and the time line is unchanged. When "Free time" is picked on a filled block, Then it shows "Free time" and the sub-line, and its match goes to "Also a match".
- **AT3** (R1, R3) Given a group of 4 and a solo session, each with a timed plan and at least one unplaced match, Then every participant (creator and guests; the solo creator) gets tiles and the same options for the same block.
- **AT4** (R3, R4) Given a curated pair session with a window, 2 matches placed and 2 under "Also a match", Then every block's options are both unplaced matches (curated cards always fit), meal rule permitting.
- **AT5** (R4, R7) Given an untimed plan (Not sure yet on When) with matches bar, bowling, cafe, arcade, museum in results order, so the generated steps are 1 Something fun (bowling), 2 Something fun (arcade), 3 Drinks (bar), 4 Something fun (museum), with the cafe under "Also a match", When step 3 is tapped, Then the options are the cafe and "Keep this", with no "Free time". When the cafe is picked, Then the step reads "3 · Coffee & sweets" and the bar is under "Also a match".
- **AT6** (R3, R7) Given AT1's generated plan, When the 8:30 tile is first set to "Free time" (the arcade goes under "Also a match", next to the museum) and the 8:30 tile is tapped again, Then the options are the arcade, then the museum, then "Keep this" (no "Free time"). Picking the museum fills the block as "Something fun".

**Opening hours and rules**
- **AT7** (R4) Given a places session with a stored day and a custom window 10 PM – 11:30 PM (one block), with four bar matches in results order on that day: open 6 PM – 11:30 PM, open 6 PM – 11 PM, open 10 PM – 2 AM, open 10:30 PM – 2 AM. The generated plan puts the first bar in the block. When the block is first set to "Free time" (all four bars are now under "Also a match") and its tile is tapped again, Then the options are the first and third bars only, then "Keep this". No screen says why the others are missing.
- **AT8** (R4) Given a place under "Also a match" whose details fetch failed (couldn't-load row), or a session with no stored day, Then that place is offered for every block. When it's swapped in, Then its row keeps the couldn't-load state and makes no fetch.
- **AT9** (R5) Given a plan with Dinner (restaurant A) at 7:00 and restaurant B under "Also a match", When the 8:30 tile is tapped, Then restaurant B isn't offered. When the 7:00 tile is tapped, Then restaurant B is offered, and picking it puts A under "Also a match". After that, A isn't offered for 8:30.

**Privacy: swipes and inputs**
- **AT10** (R3, R14) Given two groups of 5 with the same window, matches, order and hours fixtures, one where every match was unanimous and one where each had one pass, Then every tile's options are identical in both, and no option shows a count, "everyone" or a unanimity mark.
- **AT11** (R3) Given a pair places session with 3 matches and 5 non-matches in the 8-card pool (including one liked by exactly one person), and a curated group session with cards in some decks only, Then no tile ever offers a non-match, a near-miss or a card from anyone's deck that isn't a match. A source test confirms the options are built only from the results' match list.
- **AT12** (R15) Given a timed places plan built with hours, When the HTML, RSC/client payload and browser memory snapshot of the results page are inspected, Then no opening hours, periods or open/close times appear; only per-block lists of fitting match ids and each match's role.

**Personal and unstored**
- **AT13** (R11) Given participants A and B on results of one session, When A swaps two blocks, Then B's screen is unchanged, also after B reloads. When A reloads, Then A sees the generated plan.
- **AT14** (R10, R11, R12) Given a results page with a plan, When a participant makes 5 swaps, Then the network shows no request of any kind (no Server Action, card route, photo, Google or OpenAI), the URL, history, title, cookies, `localStorage` and `sessionStorage` are unchanged, the database is unchanged, no server log line and no analytics event is produced, and no new `logEvent` name exists.
- **AT15** (R9) Given AT1 after the museum swap, When the 8:30 tile is tapped and the arcade picked, Then the screen is identical to the generated plan.

**Limits and edge cases**
- **AT16** (R6) Given an untimed plan with every match placed, Then no tile is a button and there's no swap control; given a timed plan with every match placed, Then each filled tile offers only "Free time" and each Free time tile isn't a button.
- **AT17** (R8) Given a timed plan with one match placed and none under "Also a match", When its block is set to Free time, Then the plan still shows, every block reads Free time, the match is under "Also a match", and the note is unchanged.
- **AT18** (R2) Given tile 1's options open, When tile 2 is tapped, Then tile 1's options close and tile 2's open. When tile 2 is tapped again, or "Keep this" is chosen, Then they close with no change.

**Access control**
- **AT19** (R1) Given a session with a plan, Then no tile, option or swap control appears for a visitor (join, full, expired, not-found) or for a participant on any screen other than results. Given results with no plan (pre-plan-setup session, near-misses only, nothing liked, all-Free-time generated plan), Then results are identical to today's.

**Copy, compatibility, accessibility**
- **AT20** (R13) Given a pair, a group and a solo results screen with a plan, Then the explanation line matches *Proposed copy* for each. No text on any screen contains "interests", "profile", "invitee" or a promise that the plan will update ("we'll change", "update"). A copy test checks this.
- **AT21** (R16) Given results loaded with JavaScript disabled, Then the plan shows as the planner's today, every match once, with no buttons in the plan.
- **AT22** (R17) Given keyboard and screen-reader use, When a tile is focused, Then it reads its line and current content. Enter opens the options as a list of buttons. Escape closes them and focus returns to the tile. After a swap the change is announced politely and focus is on the tile. The design-system scan and client-handlers tests pass.
- **AT23** (R18) Given a pair session, Then live match pops up as today. Given results with swaps made, When Swipe again is tapped, Then the setup pre-fills from the session's setup, with no trace of the swaps. Near-miss, zero-match and group-count screens are unchanged.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1  | AT1, AT3, AT19 |
| R2  | AT1, AT18 |
| R3  | AT1, AT2, AT3, AT4, AT6, AT10, AT11 |
| R4  | AT4, AT5, AT7, AT8 |
| R5  | AT9 |
| R6  | AT16 |
| R7  | AT1, AT2, AT5, AT6 |
| R8  | AT1, AT17 |
| R9  | AT15 |
| R10 | AT8, AT14 |
| R11 | AT13, AT14 |
| R12 | AT14 |
| R13 | AT20 |
| R14 | AT10 |
| R15 | AT12 |
| R16 | AT21 |
| R17 | AT22 |
| R18 | AT23 |

## Verify before building (first plan task; any conflict sends the spec back)
- **V1 Terms.** Sending per-block fit lists to the browser is one more arrangement of places by Google opening hours, still with no hours shown. Confirmed by the user on 2026-11-25: covered by the planner's accepted §3.2.3(c) risk (planner V3, 2026-11-24); record it in CLAUDE.md's accepted risks in the build PR.
- **V2 Rows are reusable.** The results rows are rendered on the server. Confirm a planned row and an "Also a match" row can move between a tile and the list on the client without refetching, re-rendering on the server or requesting a photo again (R10).

## Proposed copy
- Explanation line under "Your plan":
  - pair: "Made from what you both said yes to. Tap a block to swap it. Swaps are just on your screen."
  - group: "Made from what your group said yes to. Tap a block to swap it. Swaps are just on your screen."
  - solo: "Made from what you liked. Tap a block to swap it. Swaps are just on your screen."
  - when no tile has options, the same line without "Tap a block to swap it."
- Options heading: "Swap in:". Buttons: each match's title (place name, or activity title); "Free time"; "Keep this".
- Announcement after a swap: "<time or step line> is now <title>", e.g. "7 PM – 8:30 PM is now Arcade Bar", or "… is now Free time".
- Not used: the issue's "This plan is based on your interests, and we'll change it based on how your invitees change their interest profiles." (D1).

## Changes to earlier specs (history lines in the build PR, after approval)
- **planner** *Out of scope* "Editing, reordering, swapping or re-rolling blocks" and *Later* "Swapping a block's match": swapping a block's match is now this spec. Reordering and moving a match between blocks stay out of scope.
- **planner R18** ("the browser sees only the resulting placement and the note"): the browser also receives each block's list of fitting matches and each match's role (R15 here); hours themselves still never leave the server.
- **planner R11** ("every match appears exactly once"): still true after every swap (R8).
- **CLAUDE.md** *Current status*: a line for plan swap once built. No principle changes.

## Assumptions
- **A1:** The issue's "Depends on #3" means the planner. plan-setup calls the planner "#3", and the shipped planner spec is issue #15. It is shipped, so nothing blocks this spec.
- **A2:** Under D4, tiles keep the planner's block layout (time line above the existing row), and the options and "Keep this" use the existing `SecondaryButton`.
- **A3:** No "Reset plan" button. A reload restores the generated plan, and swapping back undoes a swap (R9).
- **A4:** The plan stays visible even if swaps leave every block as Free time (R8). Hiding it mid-interaction would make the matches jump.

## Open questions
None. Questions 1–5 are answered (D1–D5). V1 confirmed by the user (2026-11-25). V2 (rows can move in the browser without refetching) is checked by the first build task.

Answered questions, kept for the record (user, 2026-11-25; recommended option chosen each time):

1. **The issue's line "This plan is based on your interests, and we'll change it based on how your invitees change their interest profiles."** The plan isn't based on anyone's interests, only on the group's matches. Sessions have no invitee profiles, and #9 isn't built, so showing the line now would promise something that doesn't happen and suggest we collect profiles. What should the plan say?
   - a) **(Recommended)** An honest line now: "Made from what you both said yes to. Tap a block to swap it. Swaps are just on your screen." The promise waits for #9 and its own privacy review.
   - b) The issue's line as written (misleading until #9 ships, and implies interest profiles exist).
   - c) The honest line plus "More ways to tweak your plan are coming." (no claim about profiles).

2. **What can go into a block when you tap it?**
   - a) **(Recommended)** Matches not already in the plan ("Also a match") that fit the block's hours, plus "Free time". Leaks nothing, because they're already on screen. Often there's nothing to offer when there are few matches.
   - b) As (a), plus matches already in other blocks (picking one exchanges the two blocks, hours permitting). More useful with few matches; more rules to build and test.
   - c) As (a), plus near-misses. **Breaks principle 2:** today near-misses show only when nothing matched, and in a pair a near-miss you passed tells you the other person liked it.
   - d) As (a), plus cards nobody matched or that weren't in your deck. Breaks principle 2 for non-matches, shows what others' picks produced, and pushes cards someone said no to.

3. **Who sees a swap?**
   - a) **(Recommended)** Only the person swapping, in that tab, never stored; a reload shows the generated plan. No storage, no requests, nobody can override anyone.
   - b) Personal, but kept for that participant until the session expires (stored with them, deleted with the session). Survives a reload; adds storage and a write.
   - c) Shared: one person's swap changes everyone's plan (stored with the session, others see it on their next load or poll). Needs conflict rules, and one person can override the group.

4. **What should a tile and its options look like?**
   - a) **(Recommended)** Today's plan blocks made tappable, with options as a short inline list of buttons under the tile, using existing components only. No design-snapshot change.
   - b) New tile and bottom-sheet components, designed first as a refreshed design snapshot, committed with the build.

5. **Must a swap keep the block's kind (dinner for dinner, drinks for drinks)?**
   - a) **(Recommended)** No: any fitting match can go in; the label follows the new match ("Something fun" at 7 PM), and the plan still holds at most one meal.
   - b) Only matches of the same role as the block's label; a Free time block takes any role. Fewer options, often none.
   - c) Any match, and drop the one-meal rule for swaps (two dinners allowed if you choose them).

## History
- 2026-11-25 draft written (issue #16): tiles with per-block options from unplaced matches only, personal and unstored swaps, no requests, hours used only to filter options, the issue's interest-profile promise not shown; open questions 1–5.
- 2026-11-25 revised with the user's answers (recommended option each time): D1 plain explanation line, promise waits for #9; D2 options are unused "Also a match" matches that fit, plus Free time; D3 swaps only on the swapper's screen, in that tab, never stored or sent; D4 existing components, no design change; D5 any fitting match, label follows it, at most one meal. Old assumptions A2–A5 and A7 became decisions; the rest renumbered A1–A4. No open questions; V1 and V2 still to confirm.
- 2026-11-25 wording fixes only, from the build plan (requirements, intent and design unchanged): AT1, AT5, AT6 and AT7 now start from plans the planner can actually generate. AT1 opens the museum 10 AM – 11 PM. AT5 uses bar, bowling, cafe, arcade, museum, so the cafe is left over. AT6 and AT7 reach their Free time block by a swap first.
- 2026-11-25 V1 confirmed by the user (same accepted §3.2.3(c) risk); spec approved by the user.
- 2026-11-25 built (plan.md T01–T04); V2 result: pass in headless Chromium 158 (each image requested once across moves, failed photo once, no page or RSC request); Firefox and Safari left to manual check M6; V1 recorded in CLAUDE.md.
