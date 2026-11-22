# Live match: "It's a match!" while swiping

Status: shipped <!-- draft → approved (user only) → building → shipped -->
Slug: live-match
Build order: new (milestone 2 candidate; CLAUDE.md "Later candidates": live "It's a match!")
Depends on: core-loop (shipped), preferences (5-card deck, shipped), design-system ("Swipe it out", merged to main in PR #6 and merged into this branch, D9)

## Summary
Today both people swipe alone, and the only payoff is the results screen after both finish, which arrives through the waiting screen's 3 s poll. This feature adds one playful moment. When you like a card the other person has **already** liked, an "It's a match!" pop-up names that card straight away. The pop-up goes only to the person who liked second, as the reply to their own swipe. The first person's screen never changes, nothing is pushed to anyone, and nothing new is stored. This is a small, explicit exception to principle 3 ("Results only after both finish"). The user accepted it (D1).

## Problem & users
- **Creator** and **Guest** (CLAUDE.md roles): two people deciding what to do together. A 5-card deck (preferences) takes about 15–30 seconds to swipe. The only reward comes at the end, after a waiting screen. Agreeing on something ("we both want bowling!") is the fun part, and right now it's delayed and flat.
- **Visitor:** not involved. They must learn nothing new.

What goes wrong today: there's no feedback during the swipe. People who sit together end up saying their swipes out loud, which defeats "say no without pressure" more than any app signal would.

## Options considered (what each leaks)
Facts that frame this:
- Both people get the same deck in the same order (core-loop R7, preferences R11). A card's answer is final once saved, and the first answer wins (`insertSwipe` ignores duplicates).
- **What results already reveal.** For every card you liked, results tell you what the other person did with it: a match means they liked it, and no match means they passed. With zero matches, near-misses reveal the rest (accepted on 2026-11-12, core-loop privacy note 5).
- **The person who likes second.** For a given card, that's whoever likes it after the other's like is already saved. It's decided card by card, not once per session.

| Option | What the second liker learns, and when | What the first liker learns | Is a pass inferable? | Effect on "say no without pressure" | Principle 3 | Transport |
|---|---|---|---|---|---|---|
| **(a) Live pop-up for the second liker only** (chosen, D1) | That the other person liked this one card, at the moment of their own like. Nothing they won't learn at results anyway, just earlier. | Nothing live. They see the match at results. | Partly, and only for cards you liked. A like with no pop-up means the other person passed **or hasn't reached that card yet**. The app never shows their progress, so the two can't be told apart. If you know they're done (you're sitting together, or they told you), it reads as a pass. Results reveal the same fact later. | Small. A pass is never announced, and the person who passed sees nothing. The new risk is a mid-swipe "you said no to X?" when the two are together. They can already have that exchange at results. | Broken for one fact per mutual like, shown only to the person who completed the match. **Smallest exception** (see R17). | None new. The match comes back as the reply to the swipe the person just made. |
| **(b) Running "N matches so far" counter** | If it updates only on your own swipe: the same as (a) without the card name, because the count goes up right after you liked a particular card. | If it also updates live for the first liker: they learn when the other person likes something they liked, and they **learn the other's passes as they happen**. "They're past card 3 and the count is still 0" means they passed on what I liked. | Yes, and more than in (a) when it's live for both. | Worse than (a) if live for both. The other person can watch your no's happen. Not better than (a) if it's own-swipe only. | Broken (a partial result). | Own-swipe only: none. Live: polling during swiping. |
| **(c) No live signal; make the reveal more exciting** | Nothing new. | Nothing new. | No new leak. | Unchanged. | Kept. | None. Waiting already polls every 3 s, within core-loop's 5 s. |
| (d) Live pop-up for **both**, pushed to the first liker | As in (a). | That the other person just liked the same card, which shows where they are in the deck. Silence while you know they're past your like reveals their pass live. | Yes, for both people, in real time. | Worst: it turns swiping into watching each other. | Broken for both people. | Polling or realtime during swiping. |

**Chosen: (a)** (D1). It gives the moment at the point of mutual like. Over the life of a session it reveals nothing beyond what results already show, only sooner, and only to the person whose own like completed the match. It needs no polling, no realtime, no schema change and no new dependency. (b) is either the same as (a) with less fun, or worse for privacy. (c) was the zero-risk fallback. (d) is rejected.

**Is faster polling or Realtime needed?** Not for (a): the signal is the reply to a request the swiper already makes. Faster polling would only matter for (b) live or (d). Two people polling every 2 s for 1–3 minutes of swiping is about 60–180 extra function invocations per session. Each one reruns `loadSessionView`, which costs a few database queries. That counts against Vercel Hobby's included function usage and adds Supabase Free database load. Supabase Realtime would have the browser connect to Supabase directly, which breaks principle 6. The alternative is a long-lived server connection, which doesn't suit Vercel's serverless functions. Realtime also has its own connection and message quotas on the Free plan. Neither is used. The waiting screen's 3 s poll stays as it is.

## Scope
**In scope**
- A live "It's a match!" pop-up for the person who likes a card second, as the reply to that swipe (option a).
- Pop-up behaviour: queueing, dismissal, keyboard and screen-reader access, reduced motion, and the last-card case.
- Hardening: the signal is computed only from saved swipes and only for a caller whose view is `swipe`.
- A CLAUDE.md update recording the exception to principle 3.

**Out of scope** (this feature)
- Any signal to the first liker during swiping. No push, polling or realtime during swiping. No "N matches so far" counter. No display of the other person's progress or finished state.
- Changes to the results screen, near-misses or "Swipe again", including a celebratory results reveal (D3).
- Changes to the join or share screens and their copy (D5).
- Auto-dismissing or non-blocking pop-ups (D4).
- Chat, notifications (email, SMS, push, browser), booking, sessions with more than 2 people, accounts, location.
- Sound, vibration/haptics, confetti, and any new animation library or dependency.
- New colours, tokens or design-snapshot changes (D5).
- Per-session opt-out ("surprise me at the end") (D2).
- Analytics or counting of matches.

**Later**
- A celebratory results reveal ("It's a match!" in `display` type), so that the person who liked first also gets a moment (D3). This needs a refreshed design snapshot, because the snapshot says results use `title` size.
- Live "they're done" feedback, which would need its own privacy review.

## User stories
- As a guest or creator, I want to know straight away when I've just liked something the other person also liked, so that agreeing feels like a win while I'm still swiping.
- As a guest or creator, I want my passes and my progress to stay invisible while I swipe, so that I can say no without being watched.
- As someone who liked a card first, I want my like to reach the other person only if they like it too, so that a one-sided like never shows.

## Requirements
**The live signal**
- **R1** When a participant's like on a card is saved, and the other participant's like on the same card was saved strictly before it (an earlier save time), the system must tell that participant it's a match, as the reply to that swipe. Only saved answers and their save times count (D6): a retry of a like whose reply was lost still gets the match, because the saved like keeps its original save time. A like that was saved before the other person's like never gets a match, however often it is re-sent (AT27). If both people like the same card at almost the same moment, it's acceptable for the pop-up to show to either one of them or to neither; it never shows to both. Two likes with the same save time show it to neither. Results are unaffected (R13).
- **R2** The match signal must depend only on what is saved, never on what the request says. If the caller's saved answer for the card is a pass, for example because a repeated or forged "like" arrives after a pass, no match is shown and the saved answer stays a pass.
- **R3** The participant who liked first gets nothing live. Their screen doesn't change, and no request is made on their behalf, while the other person swipes. Re-sending a like for a card they already liked gets them no match either (R1, D6).
- **R4** The reply to a pass, and to a like that isn't a match, must be identical whatever the other person did with that card: passed it, hasn't swiped it yet, or hasn't joined.
- **R5** While swiping, a participant can never see the other person's progress, whether they've finished, how many matches there are so far, or any card the caller hasn't swiped themselves.
- **R6** The system gives a match signal only while the caller's view is `swipe`, and only for a card in that session's deck. Visitors, finished participants, participants of other sessions, anyone on an expired or unknown link, and any session without a built deck get no signal and nothing about the other person. They get exactly the replies they get today.

**The pop-up**
- **R7** The pop-up shows the 🎉 emoji, the heading "It's a match!" in `display` type, the matched card's emoji on its category art tile, the card's title, one footnote line and one primary button (*Proposed copy*). It uses only existing design-system tokens and components, and works in both light and dark themes.
- **R8** Each matched card shows its pop-up at most once per page load. If several matches arrive before one is dismissed, the pop-ups show one at a time, in deck order. Reloading the page never brings back a pop-up that was already shown or missed. Those matches appear in results (R13).
- **R9** While a pop-up is open, the card behind it cannot be swiped by drag, button or arrow key. Saves already queued continue in the background. The pop-up closes with its button or the Escape key. On open, focus moves to the button, and screen readers announce the heading and the card title. On close, focus returns to the deck.
- **R10** With `prefers-reduced-motion: reduce`, the pop-up appears and disappears with no animation. Otherwise its entrance animation lasts at most 200 ms (fade and/or scale), and closing takes at most 200 ms. No confetti, sound or vibration.
- **R11** The pop-up appears as soon as the save is confirmed, with no extra delay. If the save fails, no pop-up shows unless a later retry succeeds. If the match check itself fails, the save is still confirmed as saved, no pop-up shows, no error is shown and nothing is logged (D8).
- **R12** If the swipe that finishes the deck is a match, the pop-up shows before the participant moves on. Its button then takes them to the screen they would have reached anyway (waiting or results).

**Unchanged behaviour and constraints**
- **R13** Results, near-misses and "Swipe again" behave exactly as before (core-loop R12–R15, preferences R15). Every mutual like appears in results, whether or not anyone saw a pop-up for it.
- **R14** The feature stores no new data. Match signals are never stored, logged, counted or sent to any third party. The swipe save request carries nothing new.
- **R15** The feature applies to every session with a built deck, including legacy sessions with a 25-card deck.
- **R16** The feature adds no network traffic beyond the existing swipe saves. There is no polling on the swipe screen and no realtime connection, and the browser never connects to Supabase. The waiting screen keeps its current polling, which updates within 5 s (core-loop R11).
- **R17** The PR that builds this feature must update CLAUDE.md principle 3 to read, as proposed: "**Results only after both finish.** One exception: when you like a card the other person has already liked, you're told it's a match for that card at that moment (live-match spec). Nothing else is shown before both finish, and the person who liked first sees nothing until results." It must also add the live match to *Current status*.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Swipes (participant, activity, liked) | Participant, as today | Server only, as today. **New:** when the caller's saved like is checked, the server reads the other participant's saved answer and its save time on that **one** card, and compares it with the caller's. This happens only while the caller's view is `swipe` | Unchanged: deleted with the session after expiry |
| Match signal (yes/no for one card) | Computed on the server from two saved swipes | Only the caller who just liked the card, and only if both saved answers are likes and the other's was saved strictly earlier | Not stored and not logged. Lives only in the open page; gone on reload |
| Pop-up content (card emoji, title, category) | The activity catalogue | Only the caller, for a card they just liked | Not stored |

No new tables, columns, cookies, env vars or third-party calls.

## Privacy & safety review
1. **No personal data:** complies. Nothing new is collected. The signal concerns a catalogue activity and two anonymous participants (R14).
2. **Nobody sees the other person's individual swipes:** complies in the letter. Only the overlap is shown: a match on a card both liked (R1). Passes are never shown (R4). **Residual inference (accepted, D2):** a like with no pop-up tells you the other person passed **or** hasn't reached that card yet. R5 keeps the two indistinguishable inside the app. Outside it, for example sitting together, it can read as a pass. Results reveal the same fact for every card you liked, so the leak is earlier, not larger. A forged "like" after a pass can't widen it (R2), and a finished participant can't probe (R6).
3. **Results only after both finish:** **conflicts.** For each mutual like, one fact (that the other person also liked this card) is revealed before both finish, to the second liker only. Smallest exception: R1, R3 and R5, with the wording in R17. Accepted by the user (D1).
4. **Unguessable links, exactly 2 people:** complies. It's unchanged, and visitors get no signal (R6).
5. **Short retention:** complies. Nothing new is stored (R14). The OpenAI exception is unaffected.
6. **Server-only data access:** complies. The signal comes back through the existing Server Action. There's no realtime, and the browser never talks to Supabase (R16).

Abuse scenarios considered:
- **Probing the other person's likes:** liking every card. The pop-ups then show exactly the cards the other person liked before you reached them. Results would show the same set at the end (AT26). No new information, only earlier.
- **Forging a like after a pass to learn the other's answer:** blocked, because the signal follows the saved answer (R2, AT6).
- **Re-sending an earlier like to watch the other person's progress:** the first liker keeps re-sending "like" for a card they liked, to learn the moment the other person likes it. Blocked, because a match needs the other's like to be saved strictly before the caller's, and the first liker's saved like stays earlier (R1, R3, D6, AT27).
- **Probing after finishing, from another browser, or after expiry:** blocked by the `swipe`-view gate (R6, AT8–AT11).
- **Watching someone's progress or passes live ("you're done and still no match?"):** nothing about the other person shows on the swipe screen (R3, R5, AT2, AT12). Two people sitting together can still compare. That's true today at results.
- **Pressure or retaliation after a "no":** the person who passed is never shown anything about it. The pop-up names only a card both liked. Its footnote says the other person sees it at the end, and nothing says the other person was told (*Proposed copy*).
- **Identifying or locating someone:** not possible. The cards are generic activities with no location.
- **A third person or a stolen link:** unchanged (core-loop R5). Visitors see join, full, expired or not-found screens only.
- **Legal:** no new personal data, so no new consent or erasure question.

## Acceptance tests
"Automated" means a Vitest unit test in `src/lib/core/` or a flow test with fakes. "Manual" means a two-browser check listed in the PR.

- **AT1** (R1, R7) *Automated rule + manual UI.* Given A liked card 2 and B is on card 2, When B likes card 2, Then B sees the pop-up with 🎉, "It's a match!", card 2's emoji tile and title, the footnote and a "Keep swiping" button.
- **AT2** (R3) *Manual.* Given A is on card 4 and liked card 2, When B likes card 2 and gets the pop-up, Then A's screen doesn't change. A's browser makes no request other than A's own swipe saves.
- **AT3** (R1, R4) *Automated.* Given A passed card 3, When B likes card 3, Then B sees no pop-up. B gets the same reply as for a like on a card A hasn't swiped.
- **AT4** (R1, R4) *Automated + manual.* Given A hasn't swiped card 5, When B likes card 5, Then B gets no pop-up. When A later likes card 5, Then **A** gets the pop-up and B's screen doesn't change.
- **AT5** (R4) *Automated.* Given card 1, When B passes it, Then B's reply is identical in each of these cases: A liked card 1, A passed it, A hasn't swiped it, no guest has joined.
- **AT6** (R2) *Automated.* Given B passed card 2 and A liked it, When B's browser sends "like" for card 2 again (retry or forged), Then the saved answer is still a pass and the reply has no match.
- **AT7** (R1, R15) *Automated.* Given a legacy 25-card session where the creator swipes before any guest joins, When the creator likes cards, Then they never get a pop-up. When the guest later likes a card the creator liked, Then the guest gets the pop-up.
- **AT8** (R6) *Automated.* Given B has finished, When B's browser sends a like for any card, Then it's rejected as today and the reply says nothing about A.
- **AT9** (R6) *Automated.* Given a session with both people joined, When a third browser, or a participant of a different session, sends a like for one of its cards, Then the reply is "not allowed" with no match information.
- **AT10** (R6) *Automated.* Given A liked card 4, When B likes card 4 at 6 days 23 hours 59 minutes after creation, Then B sees the pop-up. When it happens 7 days and 1 minute after creation, Then B gets the expired screen and no match information.
- **AT11** (R6) *Automated.* Given a preferences session whose deck isn't built yet, When either person sends a like, Then it's rejected as today, with no match information.
- **AT12** (R5) *Manual + automated render check.* Given B is mid-deck, Then the swipe screen shows no count of the other person's swipes, no "they're done", no "N matches so far", and no card B hasn't swiped yet (other than the next card already underneath).
- **AT13** (R8) *Manual.* Given A liked cards 1 and 2 and B likes both quickly, When the replies arrive, Then B sees the card-1 pop-up, then card 2's after dismissing it, never both at once. When B reloads, Then neither shows again.
- **AT14** (R1, R8, R11) *Automated (deck queue with fake action) + manual.* Given B's like on a matched card is saved but the reply is lost, When the save is retried and succeeds, Then B sees that card's pop-up exactly once.
- **AT15** (R9) *Manual.* Given a pop-up is open, Then focus is on its button and a screen reader announces "It's a match!" and the card title. Arrow keys, drags and the Pass and Like buttons don't swipe the card behind it. Escape or the button closes it and puts focus back on the deck.
- **AT16** (R10) *Manual.* Given the OS has reduced motion on, Then the pop-up appears and disappears with no animation. With it off, Then the entrance takes no more than 200 ms, and there's no confetti, sound or vibration.
- **AT17** (R11) *Manual (block the network).* Given B likes a card A liked and the save fails, Then B sees "Couldn't save your last swipe" and no pop-up. When Retry succeeds, Then the pop-up shows.
- **AT18** (R11) *Automated.* Given the check for the other's answer fails after B's like is saved, Then the reply confirms the save, there's no match (`match: false`) and no error, B's swipe is stored, and nothing is logged.
- **AT19** (R12) *Manual.* Given card 5 is the last card and A liked it, When B likes it, Then B sees the pop-up with "Keep going". When B taps it, Then B sees waiting if A hasn't finished, or results if A has.
- **AT20** (R13) *Automated (existing results tests unchanged) + manual.* Given A and B both liked cards 1 and 3, and B reloaded before card 1's pop-up appeared, When both finish, Then results list 1 and 3 in deck order. Near-misses and "Swipe again" are unchanged.
- **AT21** (R1, R13) *Manual, best effort.* Given A and B like card 2 within the same second, Then at most one of them sees a pop-up for card 2 (one or neither, never both), and that person sees it at most once. Results include card 2.
- **AT22** (R14) *Review + automated.* Given the PR diff, Then it adds no migration, column, cookie or env var. After a full session, server logs contain no activity id, match flag or participant id from this feature.
- **AT23** (R16) *Manual (browser network panel).* Given B on the swipe screen, Then the only requests are swipe saves (no timer-driven refresh). No request goes to a Supabase domain. Waiting still turns into results within 5 s.
- **AT24** (R7) *Automated + manual.* Given the pop-up's code, Then `design-system-scan.test.ts` passes (no palette colours, literals, `dark:` or faded text). In light and dark themes, Then the text meets the existing contrast pairs.
- **AT25** (R17) *Review.* Given the PR, Then CLAUDE.md principle 3 carries the exception wording from R17, and *Current status* mentions the live match.
- **AT26** (R1, R13) *Automated (abuse: probing).* Given A liked cards {1, 4}, When B likes all 5 cards after A has finished, Then B gets pop-ups for exactly 1 and 4, and results show matches {1, 4}: no more than results reveal.
- **AT27** (R1, R3, R5) *Automated (core rule + swipe flow; abuse: progress probing).* Given A liked card 2 and then B liked card 2 (B's like saved later), When A's browser re-sends "like" for card 2, Then A's reply has no match (`match: false`) and A's saved answer and save time are unchanged. Covered at the core rule (other's like saved later or at the same time → false) and at the swipe-flow level.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1 | AT1, AT3, AT4, AT7, AT14, AT21, AT26, AT27 |
| R2 | AT6 |
| R3 | AT2, AT27 |
| R4 | AT3, AT4, AT5 |
| R5 | AT12, AT27 |
| R6 | AT8, AT9, AT10, AT11 |
| R7 | AT1, AT24 |
| R8 | AT13, AT14 |
| R9 | AT15 |
| R10 | AT16 |
| R11 | AT14, AT17, AT18 |
| R12 | AT19 |
| R13 | AT20, AT21, AT26 |
| R14 | AT22 |
| R15 | AT7 |
| R16 | AT23 |
| R17 | AT25 |

## Proposed copy
Pop-up (brand book voice: feeling first, one emoji leading, no emoji in sentences or buttons):
- Emoji: 🎉
- Heading (`display`): **It's a match!**
- Line (`body`, `ink`): "You both said yes to {title}." (The art tile and title row sit above or beside it.)
- Footnote (`body-sm`, `ink-muted`): "They'll see it when you're both done."
- Button (primary): **Keep swiping**, or **Keep going** when it was the last card (R12).
- Screen-reader announcement: "It's a match! You both said yes to {title}."

Existing copy stays accurate and is unchanged. Join still says "you'll only see what you *both* like", and a live match is something you both liked (D5).

## Notes for planning (non-binding; for the senior-developer)
- **Rule in core.** Add a pure rule to `src/lib/core/` (e.g. `isLiveMatch(callerSaved, otherSaved)`, each a saved answer with its save time, or null), returning true only when both saved answers are likes **and** the other's save time is strictly earlier than the caller's (D6). Unit-test the truth table, including null, the "forged like after a pass" case, the "no other participant" case, equal save times (false) and the first liker re-sending (false, AT27).
- **Server Action.** `recordSwipe` already acts only when `loadSessionView` returns `swipe`, so `resolveView` stays the boundary and needs no new view. After `insertSwipe`, read the caller's **saved** answer and the other participant's saved answer, each with its save time, for that one activity only, and add `match: boolean` to the `{ ok: true }` branch of `SwipeResult` in `src/lib/core/swipe-input.ts`. Wrap the read so that a failure gives `match: false` and logs nothing (R11, D8). Never load the other person's full swipe list here.
- **Swipe deck.** `SwipeDeck` already drains a sequential save queue. Push matched cards to a pop-up queue keyed by activity id (once per mount). When the last save finishes the deck, defer the existing `setDone` / `router.refresh()` until the pop-up is dismissed (R12). Disable `commit()` with the same `busy`-style ref while it's open.
- **View file.** Put the pop-up in its own file, e.g. `src/app/s/[code]/views/match-popup.tsx`. Compose it from `ScreenHeader size="hero"`, the result-row art tile (`categoryArt`) and `PrimaryButton` on `surface-raised` / `radius-card` with the 1px `line` ring, over a solid `surface` backdrop that hides the deck (D7).
- **Unchanged.** No schema change, so no pgTAP or `db:types` change. `RefreshPoller` is unchanged.

## Assumptions
- **A1:** The pop-up's sheet uses `shadow-card`, treated as the top card of the stack. Behind it is a solid page-colour (`surface`) backdrop that hides the deck; there is no faded overlay or opacity scrim (D5, D7).
- **A2:** One gradient per screen: the pop-up's "Keep swiping" button. The backdrop hides the deck behind it (D7), so no other primary button is visible.
- **A3:** Legacy 25-card sessions get the feature too (R15). It's simpler than branching, and it leaks the same.
- **A4:** A missed pop-up (reload, lost reply, simultaneous like) isn't replayed. Results are the record (R8, R13). Replaying would require storing "seen" state, which goes against R14.

## Decisions
User answers of 2026-11-13. Each follows the recommendation.
- **D1 Design: option (a).** A live pop-up goes to whoever likes a card second, as the reply to their own swipe. The first liker sees nothing until results. The principle 3 exception (R17) is accepted. Why: it gives the moment at the mutual like, reveals nothing results don't already show (just sooner), and needs no polling, realtime or schema change. (b) is no better for privacy, and (d) shows each person's progress and passes to the other.
- **D2 Residual inference accepted as written.** A like with no pop-up means "they passed or haven't got there yet". Once you know they're done, it can read as a pass. The other person's progress stays hidden (R5), so it's ambiguous inside the app. Why: results reveal the same fact for every card you liked, so the leak is earlier, not larger. No opt-out.
- **D3 Results reveal not upgraded in this slice.** The results screen is unchanged, and the reveal is a Later candidate. Why: it keeps the slice small, and changing the results heading would need a refreshed design snapshot.
- **D4 The pop-up closes by its button or Escape only.** No auto-dismiss and no non-blocking banner (R9). Why: it's simplest for focus and screen readers, and the deck is short.
- **D5 Built from existing tokens and components, with no snapshot change.** The pop-up is composed from `ScreenHeader` hero, the art tile and `PrimaryButton` on a `surface-raised` sheet with `radius-card`. The snapshot already reserves `display` type, 🎉 and the brand gradient for "the match reveal". The *Proposed copy* is used as written, including "They'll see it when you're both done." Join and share screens and their copy are unchanged.

Planning refinements of 2026-11-13 (senior-developer's questions; the user chose the recommendations):
- **D6 Second liker by save order.** A match needs both saved answers to be likes **and** the other person's like saved strictly before the caller's (R1, R3, AT27). Why: without it, the first liker could keep re-sending "like" on an earlier card and learn the other person's progress live (against R3/R5). A retry after a lost reply still works (AT14); the cost is that two likes with the same save time show the pop-up to neither, which R1 allows.
- **D7 Solid backdrop.** Behind the pop-up is a solid page-colour (`surface` token) backdrop that hides the deck, with no faded overlay (A1). Why: the design rules forbid opacity-faded colours, and hiding the deck keeps one gradient on screen and no unswiped card visible (A2, AT12).
- **D8 No logging on a failed match check.** If the check fails, the reply is `match: false` and nothing is logged (R11, AT18). Why: R14 forbids logging match signals, and a failure event would add a fixed event name for no product need.
- **D9 Base branch.** design-system ("Swipe it out") is merged to main (PR #6) and into this branch, so its tokens and components are available as a dependency. Why: the header previously said it was only on this branch.

No open questions remain.

## History
- 2026-11-13 draft written (options a–d analysed; option a recommended)
- 2026-11-13 revised: the user answered all five open questions with the recommendations, recorded as D1–D5. Assumptions about the chosen design moved into Decisions, the opt-out was dropped from Later, and the results reveal moved to out of scope and Later. Status stays draft until the user explicitly approves.
- 2026-11-13 approved by the user.
- 2026-11-13 refined after planning, approved by the user (status stays approved): D6 second-liker rule by strict save order (R1, R3 wording; AT14, AT21 updated; AT27 added), D7 solid `surface` backdrop (A1, A2), D8 no logging on a failed match check (R11, AT18), D9 design-system now on main (header).
- 2026-11-15 async-swipe widens R6 to "a card in the caller's current round" (async-swipe R19); R12's next screen can now be round 2; "same deck, same order" in Options considered holds only for legacy sessions.
- 2026-11-21 real-places: live match works unchanged on pool cards; the pop-up shows the place name already shown on the card (or its kind's label if it couldn't load) on its kind's emoji tile, no photo.
- 2026-11-21 plan-setup: R15 applies to pairs only; groups of 3 or more and solo sessions have no live match.
