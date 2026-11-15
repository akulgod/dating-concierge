# Async swipe: per-person decks, a swap round, results whenever the second person finishes

Status: draft <!-- draft → approved (user only) → building → shipped -->
Slug: async-swipe
Build order: new (after live-match)
Depends on: core-loop (shipped), preferences (shipped; this spec changes its deck model), live-match (built; this spec widens where it can fire), design-system (shipped)

## Summary
Today the shared 5-card deck is built only after both people submit picks (preferences R11), so the creator picks and then sits on "waiting for picks" until the guest joins and picks. With this feature each person's picks build **their own** 5-card deck the moment they submit, so the creator can pick, swipe and leave straight away, and results appear whenever the second person finishes. Round 1: each swipes their own deck; matches are cards both liked. If round 1 has zero matches, a swap round starts automatically: each swipes the other's deck, minus cards they already swiped. If that still gives zero matches, near-misses and "Swipe again" show as today. The creator's start screen keeps the share link but no longer blocks: "Start" goes straight to picks. The done screen shows the link again while the guest hasn't joined, or a neutral "not finished yet" status once they have, plus a "nudge" (native share sheet, falling back to copy). No notifications, no new data types, no new dependencies.

**Complexity flags.** This is one shippable slice, but not a tiny one. It needs a schema change (a deck per participant and a second "finished" marker), round logic in `resolveView`, results over two decks, and a legacy branch for shared-deck sessions. *Notes for planning* describes how the legacy branch can mostly be avoided. The "Swipe again with the same partner" and "pick one for us" ideas stay under *Later*.

## Problem & users
- **Creator:** wants to say what they're into, swipe and be done in about a minute, without waiting for the other person to turn up. Today they're stuck on `waiting_picks` until the guest joins and picks, which can take hours.
- **Guest:** joins whenever they like (minutes or days later), picks, swipes, and wants to see results straight away if the creator is already done.
- **Visitor:** unchanged. They see only the join, full, expired or not-found screens.

What goes wrong today: swiping is already async once a deck exists, but the deck only exists once both have picked. So the first person can't do anything useful until the second shows up, which breaks "fast, low-friction".

## Scope
**In scope**
- A non-blocking start screen for the creator (share link + "Start", which goes straight to picks).
- One deck per participant, built from that participant's picks alone, immediately on submit.
- Round 1 (own deck), automatic round 2 (the other's remaining cards) on zero round-1 matches, results after the last round both finished.
- The done screen: share link while the guest hasn't joined, plus a share nudge (Web Share API, falling back to copy).
- Live match in both rounds, with the existing live-match rules.
- Legacy sessions (shared `sessions.deck`) keep the old behaviour; in-flight preferences sessions without a deck move to per-person decks.
- CLAUDE.md and earlier specs updated in the build PR.

**Out of scope** (this feature)
- Notifications of any kind (push, email, SMS, browser), and anything the system sends on a person's behalf.
- Recovering a participant on another browser or device (the cookie is the identity; see *Known limitations*).
- Opting out of round 2, a third round, or "show me more" after round 2.
- Editing picks, or rebuilding a deck after it's built.
- Showing the other person's progress (picking, swiping, how far) or why any card is in any deck.
- Changes to the picks screen's chips, text box, LLM call or fallback (preferences R2–R8, R21–R28 unchanged).
- Changes to expiry (7 days), cleanup, the catalogue, analytics.
- A celebratory results reveal (live-match D3).

**Later**
- "Swipe again" with the same partner, building fresh decks that exclude cards already seen (preferences *Later*).
- "Pick one for us" on results.
- Letting a returning person recover their spot on a different browser (would need some form of recovery code; its own spec and privacy review).

## User stories
- As a creator, I want to pick and swipe straight after creating the session, then send the link and leave, so that I don't wait for the other person.
- As a guest, I want to see what we both liked as soon as I finish, if the creator already finished.
- As either person, when we didn't overlap, I want a few more ideas to swipe instead of an immediate "no match".
- As either person, I want a quick way to tell the other "your turn" through my usual chat app, without the app asking for anyone's number or email.
- As either person, I want the other never to see my picks, what I typed, or my individual swipes.

## Decisions
The user's decisions on the request (2026-11-15):
- **D1 Per-person decks.** Each participant's picks build their own 5-card deck immediately on submit (creator: deck A, guest: deck B), without waiting for the other's picks. A deck is built from one person's interests only: their free-text matches first, then their chosen categories in rotation, topped up to 5 with other active activities if needed, shuffled with a fixed per-deck seed. The two-person fairness rules (both-interested first, alternation) are removed. This reverses preferences' "Per-person decks: out of scope" and supersedes preferences D1.
- **D2 Round 1.** Each swipes their own deck. When both have finished round 1, matches are cards both liked. That's only possible on cards in both decks.
- **D3 Round 2 (swap) on zero round-1 matches.** Each person then swipes the other person's deck, skipping cards they already swiped, so round 2 can have fewer than 5 cards. It's automatic, with no opt-in button. The wording is neutral and never says "their picks" or "their deck" ("No match yet. Here are a few more ideas."). Results after both finish round 2: cards both liked across everything each swiped.
- **D4 Not guaranteed.** If round 2 still gives zero matches, the existing near-misses and "Swipe again" show.
- **D5 Async walkthrough.** Creator picks, swipes deck A, sees the done screen ("You're done. Come back to this link to see what you both liked", with the link), and leaves. Guest joins, picks, swipes deck B. If there's a match, the guest sees results now and the creator sees them on return. If not, the guest goes straight into deck A's remaining cards, because the creator has already finished round 1. Creator returns: results, or deck B's remaining cards, then results. Round 2 starts as soon as both have finished round 1 with zero matches. A person who finishes round 1 while the other hasn't waits.
- **D6 Non-blocking start screen (revised 2026-11-15; replaces "skip the share screen").** After creating a session, the creator sees a start screen with the share link and a "Start" button. Start goes to the creator's picks at once; nothing waits on the guest. On the done screen: if the guest hasn't joined, the share link (and nudge) shows; if the guest has joined but hasn't finished, a neutral status line shows. The status line carries no card counts, no round information and nothing about the other's picks or swipes, and its wording must fit a guest who is still picking as well as one who is swiping.
- **D7 Share nudge, no notifications.** When a person finishes and the other still has something to do, or results are ready for them, a nudge opens the native share sheet (Web Share API), falling back to copying, with a short message such as "I'm done, your turn: <link>". No push, email or SMS, no new infra or dependencies.
- **D8 Sharper inference accepted.** In round 2 a person sees cards from a deck built purely from the other person's interests and free-text matches. That's sharper than preferences D5, and the user explicitly accepts it. Still never show chips, text or any attribution of why a card is there, and round-2 copy stays neutral. Nobody sees the other's individual swipes; only overlap plus unattributed near-misses.
- **D9 Live match in both rounds.** In round 2 each person swipes cards the other already swiped, so either can get "It's a match!". In round 1, cards in both decks can trigger it for whoever likes second. Live-match rules are unchanged: only the second liker, only at that moment.

The user's answers to the first draft's open questions (2026-11-15):
- **D10 Principle 3 wording.** Add a second named exception next to live match, using the wording in *Proposed copy* (R27).
- **D11 Sessions in flight at deploy** (picks in, no deck): do nothing special. No migration and no repair step aimed at them. They must be safe: no errors, they show a waiting screen until they expire, and cleanup deletes them (R22). See Open question 1 for how this interacts with the general repair in R4.
- **D12 Share link timing:** superseded by the revised D6 (start screen plus done screen).
- **D13 Another browser or device:** accepted as a known limitation. The done-screen copy says to come back to this link on this browser.
- **D14 Results nudge:** only for the participant who finished last (R17).
- **D15 Round-2 start:** one line above the round-2 cards, "No match yet. Here are a few more ideas.", with no new screen (R9).

## Requirements

### Entry and picks
- **R1** After creating a session (from the landing page or "Swipe again"), the creator sees the start screen: the share link, Copy link, Share (where the device supports it) and a **Start** button (D6). Nothing on it waits for the guest. Start takes the creator to the picks screen at once, whether or not anyone has joined. Reopening the link before picking shows the start screen again while no guest has joined; once a guest has joined, it goes straight to picks.
- **R2** A guest reaches the picks screen straight after tapping "Join" (unchanged, preferences R1). The guest can join and pick at any time before expiry, whatever the creator has done.
- **R3** When a participant submits valid picks, the system must build that participant's deck at once, and the participant's next screen is their first card. It must not wait for the other person to join, pick or swipe. Picks validation, the free-text step, its fallback, and the limit of at most one LLM call per participant are unchanged (preferences R2–R8, R21–R28).
- **R4** If a participant has submitted picks but their deck isn't built yet (the free-text step is still running in another request, or the build failed), they see a "Getting your cards ready…" screen. It must turn into their first card within 5 seconds of the deck being built, without a manual refresh. A missing deck is built by the next page load or refresh from that participant. Each participant gets exactly one deck, even with concurrent submissions or loads.

### The per-person deck
- **R5** A participant's deck depends only on their own picks and the active catalogue, never on the other person's picks, swipes or deck. It has exactly 5 activities, or every active activity if fewer than 5 are active. Only active activities are eligible. Cards are chosen in this order until there are 5:
  1. the participant's matched activities (preferences R7, R23), one category at a time in rotation;
  2. activities in their chosen categories, one category at a time in rotation (no category gets a second card before every chosen category with cards left has one);
  3. any other active activity, in category rotation.

  Ties within a category are broken by a random order that is fixed per deck.
- **R6** The final order of a deck is shuffled, so a card's position doesn't show why it's there. The randomness is fixed per participant's deck: building the same participant's deck twice gives the same deck. Two participants with identical picks (in the same session or different ones) can get different decks. Once built, a deck never changes, even if the catalogue changes later.

### Rounds
- **R7** **Round 1:** each participant swipes their own deck, in its order. A participant has finished round 1 once they've swiped every card in it. Swipes can't be changed (core-loop R10).
- **R8** The system decides between results and round 2 only once both participants have finished round 1, and only from what both saved. If at least one activity was liked by both, both participants get results (R11).
- **R9** **Round 2:** if both have finished round 1 and no activity was liked by both, round 2 starts automatically for both, with no button to opt in or out. A participant's round-2 cards are the other person's deck minus every card they've already swiped, in the other deck's order. The progress counter counts round-2 cards only ("1 of 3"). The round-2 swipe screen shows the line "No match yet. Here are a few more ideas." (*Proposed copy*), and no other text about the round.
- **R10** A participant has finished round 2 once they've swiped every one of their round-2 cards. A participant with no round-2 cards (their deck already contained every card of the other's) has finished round 2 the moment it starts. If both have none, results show straight away.
- **R11** **Results** show once both have finished round 1 with at least one match (R8), or both have finished round 2. Matches are the activities both liked among everything they swiped in this session. With zero matches, results show near-misses (activities exactly one person liked among those cards, unattributed) and "Swipe again", as core-loop R14. Both people see the same lists in the same order: catalogue order (**Assumption A1**).
- **R12** A participant can swipe only the cards of their current round: their own deck in round 1, their round-2 cards in round 2. The server must reject any other swipe (a card from the other's deck during round 1, any card while waiting or on results, a card outside both decks) and store nothing.
- **R13** **Waiting:** a participant who has finished their current round while the other hasn't finished that round (or hasn't joined or picked) sees the done screen. It's the same screen in both rounds. When the other person finishes, the open done screen turns into round 2 or results within 5 seconds without a manual refresh, as the waiting screen does today. Reopening the link later shows the right screen directly.
- **R14** Until R8's condition holds, nothing either person sees depends on the other's swipes or on how many matches there are. On any screen, a participant learns about the other's progress only (a) whether they've joined, (b) while on the done screen, that the other hasn't finished the current round (which the done screen already implies), (c) that round 2 or results have started, and (d) live matches (R19). The done screen never says whether the other is picking, swiping, in which round or how far they are.

### Done screen and nudge
- **R15** The done screen depends only on whether the other person has joined. While the guest hasn't joined, the creator's done screen shows the share link with Copy link and (where supported) Share, as the start screen does. Once the other has joined (always true for the guest), it shows instead the status line "They haven't finished yet." (*Proposed copy*, Open question 2) and the nudge (R16). The status line is the same whether the other person hasn't tapped Start, is picking, or is swiping in either round.
- **R16** The done screen has a nudge (the Share button while the guest hasn't joined; a "Nudge them" button once they have; Open question 3). On devices with the Web Share API it opens the native share sheet with a short message and the session link (*Proposed copy*). Without it, it copies the message and the link to the clipboard and shows a "Copied" confirmation; if copying fails, the link is shown to select by hand. Cancelling the share sheet shows no error. The message contains nothing about picks, swipes, matches or rounds.
- **R17** The results screen shows a nudge ("Tell them the results are in") only to the participant who finished last, because the other one hasn't seen the results yet (D14). "Finished last" is judged by finish times only. It behaves as R16, with its own message.
- **R18** The system itself never sends anything to anyone: no push, email, SMS or browser notification. The nudge text is put together in the browser and goes only to the share sheet or clipboard. Nothing about it is stored, logged or sent to analytics.

### Live match
- **R19** Live match (live-match R1–R12) works in both rounds, for a like on a card in the caller's current round. In round 1 it can only fire on a card in both decks, for whoever likes it second. In round 2, every card has already been swiped by the other person, so a like on a card they liked gives the pop-up. The first liker still sees nothing live. The pop-up's button on the last card of a round goes to whatever screen comes next: the done screen, round 2 or results.

### Privacy
- **R20** Neither participant can ever see the other's chips, free text or matched activities, or anything saying why a card is in any deck or whose deck it came from. No screen, button or message uses wording like "their picks", "their deck", "they chose" or "picked for you". Results don't say which round or deck a card came from.

### Existing sessions, expiry, unchanged behaviour
- **R21** Sessions that already have a shared deck (legacy 25-card sessions and preferences-era 5-card sessions) keep the old behaviour: both swipe the shared deck, there's no round 2, and results and near-misses work as before. In a legacy 25-card session, a creator with no guest and no swipes still sees the share screen with "Start swiping".
- **R22** The build adds no data migration and no special handling for sessions that, at deploy, have no shared deck but have picks (D11). Opening such a session must never show an error or crash, for either participant or a visitor. At worst a participant stays on "Getting your cards ready…" (or the waiting screen) until the session expires; then it shows the expired screen like any other, and cleanup deletes it with its picks. If the general rules (R3, R4) happen to give such a participant a deck, that is acceptable too (Open question 1).
- **R23** Expiry is unchanged: a session expires 7 days after creation and shows the expired screen in any round, to everyone. Picks, decks and swipes are deleted with the session (daily cleanup, so at most about 8 days).
- **R24** "Swipe again" still creates a new session with the person tapping it as creator (R1); the other person makes their picks again.
- **R25** Visitors and access are unchanged (core-loop R4–R6, preferences R6). A visitor can't see, build or swipe any deck. A participant of another session is a visitor here.
- **R26** The feature adds no personal data, no new dependency, env var, hosted service, cookie or analytics event.
- **R27** The PR that builds this feature must update CLAUDE.md: principle 3 with the round-2 exception, worded as in *Proposed copy* (D10), *Current status*, and the architecture notes that describe `sessions.deck`, `selectDeck` and `waiting_picks`. It must also add a dated line to the *History* of `preferences/spec.md`, `live-match/spec.md` and `core-loop/spec.md` naming the requirements this spec supersedes (*Changes to earlier specs*).

## Changes to earlier specs
- **preferences:** superseded are R1's button label only ("Pick what you're into" becomes "Start"; the share screen first stays), R9 ("waiting for picks", replaced by R4 and R13), R10 (now "until **your** deck is built"), R11–R14 (one shared deck, two-person rules and seed; replaced by R5, R6 and R4), R15's "n of 5" (round 2 counts its own cards) and R17's "the only thing either learns is the shared deck" (now also the other's deck in round 2, D8). Also superseded: D1, D5 (sharpened by D8), and "Per-person decks" in *Out of scope*.
- **live-match:** R6 "a card in that session's deck" becomes "a card in the caller's current round" (R19). R12's next screen can now be round 2. The "same deck, same order" fact in *Options considered* holds only for legacy sessions.
- **core-loop:** R2 still holds (share link after creating, start before the guest joins); "Start swiping" becomes "Start", then picks. R7 (one fixed deck per session) holds for legacy sessions only. R10–R12 now apply per round (R7–R13). R13 and R14's "in deck order" becomes catalogue order (A1).

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Per-person deck (up to 5 catalogue activity ids, in order) | Built by the system from one participant's picks | Its owner, card by card, in round 1. The other participant, minus cards they already swiped, only if round 2 starts. Never labelled as whose | Deleted with the session (at most about 8 days) |
| Round finish times (round 1, round 2) per participant | Derived when the last card of a round is swiped | Server only. They decide waiting, round 2 and results, and which participant finished last (R17) | Deleted with the session |
| "Round 1 had a match" (yes/no) | Derived from both people's saved likes, only once both finished round 1 | Both participants, implicitly: results or round 2. The same fact a zero-match result already shows | Not needed as stored data (the plan may store or compute it) |
| Picks (chips, matched ids), free text | Unchanged (preferences) | Unchanged: server only; free text never stored | Unchanged |
| Swipes | Unchanged | Server only; the overlap and unattributed near-misses, as today; one card of the other's, as a live-match yes/no | Unchanged |
| Nudge message (fixed text + session link) | Built in the browser | Whoever the person sends it to through the share sheet or clipboard | Never reaches our server; not stored |

No names, contact details or location. No new cookie: the participant cookie already lasts 7 days.

## Privacy & safety review
1. **No personal data:** complies. Nothing new is collected. The nudge uses the device's own share sheet, so we never see a phone number or chat contact (R18). The free-text path is unchanged, including the OpenAI exception.
2. **Nobody sees the other person's individual swipes:** complies in the letter. Results still show only the overlap and unattributed near-misses (R11). **Accepted, sharper inference (D8):** in round 2 you see cards from a deck built from the other person's interests alone. Cards you didn't get in your own deck point at their chips or what they typed (a "Karaoke" card can reveal that they typed "karaoke"). This shows interests, not yes/no answers. R20 keeps every card unlabelled. **New route to that inference:** anyone can force round 2 by passing every card in round 1, and so see the other's remaining deck. That's accepted as part of D8, and it costs them every round-1 match.
3. **Results only after both finish: conflicts, in one small way.** Round 2 starting tells both people that round 1 had zero matches before the whole session is finished. The user accepted it: it's the same fact a zero-match result shows. Live match is unchanged and now also fires in round 2 (R19). R14 keeps every other early signal out. The user chose to name it as a second exception in CLAUDE.md principle 3 (D10, R27).
4. **Unguessable links, exactly 2 people:** complies, with no change to links or the 2-person limit. **More exposure:** a creator who returns on a different browser before the guest joins sees "Join" and can take the guest spot themselves, which locks the real guest out (*Known limitations*, accepted in D13). This was possible before, but async use (come back later, maybe from a chat app's in-app browser) makes it more likely.
5. **Short retention:** complies. Decks and round times are deleted with the session (R23). The OpenAI exception is unchanged, and still at most one call per participant.
6. **Server-only data access:** complies. Decks, rounds and the round-1 decision live on the server. The browser gets only the caller's current cards and screen. The nudge uses only browser APIs (Web Share, clipboard) and talks to no new service.
7. **Analytics is cookieless and URL-masked:** complies. No custom events (R18, R26). Session URLs are already masked, and the done screen is on `/s/[code]`.

Abuse scenarios considered:
- **Learning the other's interests through round 2:** covered in item 2, and accepted (D8). Nothing names chips, text or reasons (R20).
- **Hidden messages through free text into the other's round 2:** the deck holds only catalogue activities, and model output is never shown (preferences R21, R22). The worst you can do is put up to 5 catalogue cards in your own deck, which the other might see in round 2.
- **Steering the other person's deck:** impossible. A deck depends only on its owner's picks (R5).
- **Watching the other's progress:** the done screen is the same whatever they're doing (R14, R15). Its status line says only "not finished", which being on the done screen already implies. Seeing round 2 or results tells you they finished round 1, as waiting turning into results does today.
- **Probing likes through live match in round 2:** liking every round-2 card shows exactly which of those cards the other liked, and results show the same at the end (live-match AT26). No new information, only earlier.
- **Pressure or retaliation after a "no":** nothing tells either person who passed on what. The nudge text is neutral, user-initiated and never sent automatically (R16, R18). There's no "they're waiting for you" signal from the system.
- **Spamming the other through nudges:** the system sends nothing. Any message goes through the person's own chat app, under their own name.
- **A third person with the link:** unchanged (core-loop A4). They can take the guest spot only until the guest joins. The link is shared from the start screen as today, so the window is the same as today, though it can last longer when the guest joins days later.
- **Identifying or locating someone:** not possible. The cards are generic, with no location, and nothing identifies either person.
- **Legal:** no new personal data, so no new consent or erasure question.

## Known limitations
- **Another browser or device:** the participant is the cookie on one browser (core-loop R6). Returning on another browser shows "This session is full" once the guest has joined. Before the guest joins, it shows "Join", which would make the creator the guest of their own session. Private browsing that clears cookies on close has the same effect. Recovering a participant is out of scope. Accepted (D13); the done-screen copy says "on this browser".
- **A tab left open on the done screen** polls every 3 s while visible, as the waiting screen does today. It stops while the tab is hidden.

## Acceptance tests
"Unit" means a Vitest test in `src/lib/core/` or a flow test with fakes. "Manual" means a two-browser check listed in the PR. Catalogue counts below are the current seed: Food & drink 5, Entertainment 6, Active 4, Outdoors 4, Culture 3, Chill 3 (25 active).

### Happy path: the async walkthrough
- **AT1** (R1) Given a visitor on the landing page, When they tap "Start", Then they see the start screen with the share link, Copy link, Share (where supported) and **Start**. When they tap Start with no guest joined, Then the picks screen shows at once, with no waiting step.
- **AT44** (R1) Given a creator on the start screen who hasn't tapped Start, When they reopen the link with no guest joined, Then they see the start screen again. Given a guest has joined before the creator tapped Start, When the creator reopens the link, Then they go straight to picks.
- **AT2** (R3) Given a creator with no guest, When they submit 3 chips, Then their next screen is card 1 of 5. No guest has joined and nothing waits.
- **AT3** (R7, R13, R15, R16) Given the creator has swiped all 5 cards and no guest has joined, Then they see the done screen with "You're done.", "Come back to this link on this browser to see what you both liked.", the share link, Copy link and Share (where supported). There's no status line.
- **AT4** (R2, R3, R5) Given the creator finished round 1 a day ago, When a second browser joins, picks {Active, Outdoors, Entertainment} and submits, Then it sees card 1 of 5 of its own deck. Every card in it is Active, Outdoors or Entertainment, or one of the guest's free-text matches.
- **AT5** (R8, R11) Given decks A and B both contain "Bowling", the creator liked it in round 1, When the guest likes it and finishes round 1, Then the guest sees results with "Bowling". When the creator reopens the link, Then they see the same results, with no round 2.
- **AT6** (R9) Given the creator finished round 1, decks A and B share 2 cards, and no card was liked by both, When the guest swipes their last round-1 card, Then the guest's next screen is round 2: the 3 cards of deck A that aren't in deck B, in deck A's order, with "No match yet. Here are a few more ideas." and the counter "1 of 3".
- **AT7** (R9, R13) Given AT6's state with the guest in round 2, When the creator reopens the link, Then they see round 2: the 3 cards of deck B that aren't in deck A, counter "1 of 3".
- **AT8** (R10, R11, R13) Given AT7's state, When the guest finishes round 2 first, Then the guest sees the done screen. When the creator then finishes round 2, Then both see results (the guest within 5 s if the screen is open). An activity from deck B that the guest liked in round 1 and the creator liked in round 2 is listed as a match.
- **AT9** (R11, D4) Given both finished round 2 with no activity liked by both, Then both see "No perfect match this time.", the unattributed near-misses across all cards either swiped, and "Swipe again".
- **AT10** (R10) Given deck A and deck B hold the same 5 activities and round 1 had no match, When the second person finishes round 1, Then both go straight to results with near-misses. Neither sees a round-2 screen or an empty deck.
- **AT11** (R13) Given both are swiping round 1 at the same time, When the guest finishes first, Then the guest sees the done screen. When the creator then finishes with zero matches, Then the creator goes straight into round 2, and the guest's open done screen turns into round 2 within 5 seconds.

### Deck selection (unit tests on the pure function)
- **AT12** (R5) Given chips {Culture, Chill, Outdoors} and no free text, Then the deck has 5 cards, all from those categories, at least 1 from each and at most 2 from any.
- **AT13** (R5) Given chips {Food & drink, Culture, Chill} and matched activities ["bowling", "karaoke"], Then the deck contains "Bowling", "Karaoke" and exactly one card each from Food & drink, Culture and Chill.
- **AT14** (R5) Given 5 matched activities, Then the deck is exactly those 5, whatever the chips.
- **AT15** (R5) Given all 6 chips and no free text, Then the deck has 5 cards from 5 different categories.
- **AT16** (R5) Given a test catalogue where the chosen categories hold only 3 active activities, Then the deck has those 3 plus 2 activities from other categories.
- **AT17** (R5) Given only 4 active activities, Then the deck has those 4 and the counter reads "n of 4". Given a retired activity in a chosen category, Then it's never in a deck.
- **AT18** (R5) Given a fixed participant and picks, When the deck is built with the other participant's picks set to 10 different values (or absent), Then it's identical every time.
- **AT19** (R6) Given one participant's picks and seed, When the deck is built twice, Then the results are identical. Given 20 participants with identical picks, Then at least two decks differ in content or order. Given AT13's picks over 20 seeds, Then "Bowling" and "Karaoke" are not always in positions 1–2.
- **AT20** (R6) Given a built deck, When an activity in it is retired afterwards, Then the deck is unchanged and the card can still be swiped in round 1 or round 2.

### Not-ready deck, concurrency, failure
- **AT21** (R4) Given a participant's picks are stored but the deck build failed (simulated), When they reload, Then the deck is built and they see card 1. While it's missing, they see "Getting your cards ready…", never a card or the other's state.
- **AT22** (R4) Given a participant's picks with free text are claimed and the text step is still running, When the same participant opens the link in a second tab, Then that tab shows "Getting your cards ready…" and moves to card 1 within 5 seconds of the deck being built.
- **AT23** (R3, R4) Given one participant sends 5 concurrent picks submissions with text, Then exactly one deck is stored for them and at most one LLM call is made. Across both participants, at most 2 calls are made.

### Gating and access control
- **AT24** (R12) Given the guest is in round 1, When they send a crafted swipe for a card that's only in deck A, Then it's rejected and nothing is stored. Given a participant in round 2, When they send a swipe for a round-1 card again or for a card in neither deck, Then it's rejected and the saved answer is unchanged.
- **AT25** (R8, R14) Given the creator finished round 1 and the guest is on card 3 of 5 (having liked a card the creator liked), When the creator reloads, polls or sends any crafted request, Then they get the done screen, with no results, no round 2 and no match information.
- **AT26** (R14, R15) Given the creator is on the done screen and the guest has joined, Then it shows "They haven't finished yet." and the nudge, and its HTML is identical in each of these cases: in round 1, the guest has joined but not picked, or is on card 2 of their deck; in round 2, the guest is on round-2 card 1 or on their last round-2 card. It shows no card count, round or anything about the guest's picks or swipes. Given no guest has joined, Then it shows the share link instead of the status line.
- **AT45** (R15) Given the creator shared the link from the start screen but never tapped Start, When the guest joins, picks and finishes round 1, Then the guest sees the done screen with "They haven't finished yet." and the nudge, the same as if the creator were mid-swipe.
- **AT27** (R25) Given both have joined, When a third browser opens the link at any round, Then it sees "This session is full", and no picks, deck build, swipe or nudge is possible. Given a participant of session X, When they post picks or swipes to session Y's code, Then they're treated as a visitor of Y, and X and Y are unchanged.
- **AT28** (R23) Given a session in round 2, When it's opened 7 days and 1 minute after creation, Then both participants see "This session has expired" and a crafted swipe is rejected. At 6 days 23 hours, round 2 still works. After cleanup, its picks, decks and swipes no longer exist.

### Nudge
- **AT29** (R16) *Manual.* Given a device with Web Share, When the creator taps the nudge on the done screen (guest joined), Then the share sheet opens with "I'm done, your turn:" and the session link. Cancelling it shows no error.
- **AT30** (R16) *Manual + unit (message builder).* Given a browser without Web Share, When the nudge is tapped, Then the clipboard holds the message and the link, and "Copied!" shows. Given clipboard access is denied, Then the link is shown to select by hand. The message is the same in round 1 and round 2, and doesn't depend on any swipe or match.
- **AT31** (R17) Given the creator finished first and the guest finished last, When each opens results, Then only the guest's results screen shows "Tell them the results are in". The creator's results screen has no nudge.
- **AT32** (R18, R26) *Review + manual (network panel).* Given a whole session using the nudge, Then no request leaves the browser for the nudge except the share sheet or clipboard. No new analytics event, cookie, env var or dependency appears in the diff, and server logs contain no nudge entry.

### Live match
- **AT33** (R19) Given decks A and B both contain "Karaoke" and the creator liked it in round 1, When the guest likes it in round 1, Then the guest sees "It's a match!" and the creator's screen doesn't change.
- **AT34** (R19) Given round 2, When the guest likes a deck-A card the creator liked in round 1, Then the guest sees the pop-up. When the creator likes a deck-B card the guest liked in round 1, Then the creator sees the pop-up. A like on a card the other passed gets the same reply as a pass (live-match R4).
- **AT35** (R19) *Manual.* Given the last card of round 1 is a match, When its pop-up's "Keep going" is tapped, Then the person goes to the done screen, round 2 or results, whichever applies.

### Privacy
- **AT36** (R20) Given every screen in both rounds and on results, its HTML and every server action reply, Then none contains the other's chips, free text, matched activities, a deck owner, or a reason a card is shown. A copy scan of `src/app/s/[code]/` finds no "their picks", "their deck", "they chose" or "picked for you".
- **AT37** (R11, R20) Given both see results, Then both get the same matches or near-misses in the same (catalogue) order. Nothing on the screen indicates a round or which deck a card came from.

### Existing sessions, unchanged behaviour
- **AT38** (R21) Given a legacy 25-card session where the creator is on card 10, When they reopen after deploy, Then they see card 11 of 25. When both finish with zero matches, Then they get near-misses and "Swipe again" straight away, with no round 2. A creator of a legacy session with no guest and no swipes still sees the share screen, and its button goes to card 1 of 25 (no picks).
- **AT39** (R21) Given a preferences-era session with a shared 5-card deck and both mid-swipe, When both finish with zero matches, Then they see near-misses, with no round 2.
- **AT40** (R22) Given a session created before deploy with no shared deck, where the creator submitted picks and the guest has joined and picked, or hasn't joined, or hasn't picked: When either participant or a visitor opens or polls the link after deploy, Then the page renders a normal screen with no error, never an error page. At 7 days and 1 minute after creation, Then everyone sees "This session has expired". After cleanup runs, the session, its participants and its picks no longer exist. No migration in the build PR touches these sessions.
- **AT41** (R24) Given the results screen, When either person taps "Swipe again", Then a new session is created with them as creator, and they land on its start screen, and Start goes to picks.
- **AT42** (R26) Given the whole flow, Then no step asks for a name, email, phone or location.
- **AT43** (R27) *Review on the build PR.* Given the diff, Then CLAUDE.md principle 3 carries the approved round-2 wording, *Current status* and the architecture notes describe per-person decks and rounds, and the three earlier specs have a dated history line naming what's superseded.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1 | AT1, AT41, AT44 |
| R2 | AT4 |
| R3 | AT2, AT4, AT23 |
| R4 | AT21, AT22, AT23 |
| R5 | AT4, AT12, AT13, AT14, AT15, AT16, AT17, AT18 |
| R6 | AT19, AT20 |
| R7 | AT3 |
| R8 | AT5, AT25 |
| R9 | AT6, AT7 |
| R10 | AT8, AT10 |
| R11 | AT5, AT8, AT9, AT37 |
| R12 | AT24 |
| R13 | AT3, AT7, AT8, AT11 |
| R14 | AT25, AT26, AT45 |
| R15 | AT3, AT26, AT45 |
| R16 | AT3, AT29, AT30 |
| R17 | AT31 |
| R18 | AT32 |
| R19 | AT33, AT34, AT35 |
| R20 | AT36, AT37 |
| R21 | AT38, AT39 |
| R22 | AT40 |
| R23 | AT28 |
| R24 | AT41 |
| R25 | AT27 |
| R26 | AT32, AT42 |
| R27 | AT43 |

## Proposed copy
Brand voice as the design snapshot: one emoji leading the heading, none in sentences or buttons.
- **Getting ready (R4):** ⏳ "Getting your cards ready…"
- **Done screen, guest not joined (R13, R15):** ✅ heading "You're done. Now send this to the person you're deciding with." Sub-line: "Come back to this link on this browser to see what you both liked." Then the share controls. Native share text: "Help me decide what we should do" (unchanged).
- **Start screen (R1):** 💌 heading "Send this to the person you're deciding with." Sub-line: "Or start now. They can join whenever." Buttons: **Copy link** / **Share** / **Start**.
- **Done screen, guest joined (R13, R15, R16):** ✅ heading "You're done." Status line: "They haven't finished yet." (fits picking, swiping and not-yet-started alike; Open question 2). Sub-line: "Come back to this link on this browser to see what you both liked." Button: **Nudge them**. Share text: "I'm done, your turn:" plus the link. Fallback confirmation: "Copied! Paste it in your chat."
- **Round 2 line (R9):** "No match yet. Here are a few more ideas."
- **Results nudge (R17):** secondary button **Tell them the results are in**. Share text: "Our results are in:" plus the link.
- **CLAUDE.md principle 3 (R27), proposed:** "**Results only after both finish.** Two exceptions: (a) when you like a card the other person has already liked, you're told it's a match for that card at that moment (live-match spec); (b) if both finish their own deck with no match, each then swipes the other's remaining cards, which tells both there was no match yet (async-swipe spec). Nothing else is shown before both finish, and the person who liked first sees nothing until results."
- Picks, join, results and pop-up copy are unchanged. The start screen's button changes from "Pick what you're into" to "Start"; legacy sessions keep "Start swiping".

## Notes for planning (non-binding; for the senior-developer)
- **Schema:** a deck per participant (for example a `deck uuid[]` on `picks` or `participants`, set only while unset, so concurrent builds can't overwrite each other) and a round-2 finish marker next to `finished_at` (round 1). `sessions.deck` stays as the legacy marker: non-null means shared-deck behaviour. New migration, pgTAP test (RLS, non-empty deck when set, at most 5 ids), regenerated `db:types`. Cleanup needs no change if the new data cascades with the session.
- **Avoid a second code path for legacy sessions:** treat a shared-deck session as both participants having deck = `sessions.deck`. Round 2 is then always empty (R10), so zero matches go straight to results, which is exactly the old behaviour (R21). Legacy decks are in catalogue order, so catalogue-ordered results (A1) don't change them either. Only the share screen's button differs: legacy goes to swiping, new sessions to picks (as today).
- **Pure core:** `selectDeck(catalogue, interest, seed)` for one person (seed from the participant id, R6). A pure "rounds" function that, from both decks, both finish markers and (only once both finished round 1) a "round 1 had a match" boolean, returns the caller's current round and cards. `resolveView` takes that boolean as input, loaded only when both have finished round 1, so the other's swipes are never read before that (R8, R14). `computeResults` over the union of both decks, ordered by catalogue position.
- **Finish markers:** `recordSwipe` sets round 1's marker when the own deck is complete, and round 2's when the round-2 cards are complete. An empty round 2 counts as finished, either set at the moment round 2 starts or derived. The existing `finishSwiping` repair applies per round.
- **Live match:** `handleSwipe`'s card check becomes "in the caller's current round cards". `isLiveMatch` is unchanged.
- **Views:** `share` stays for every session (start screen, R1), with the button relabelled; its existing rule (creator, no guest, not yet past it) is unchanged. `waiting_picks` becomes the R4 "getting ready" screen. The done screen extends `waiting.tsx`: `ShareControls` while no guest has joined, otherwise the status line and the nudge. The round-2 line goes on the swipe view. The nudge can reuse `ShareControls`' Web Share and clipboard code with a message parameter; no new dependency.
- **In-flight sessions (D11, R22):** nothing to migrate. Check only that every view tolerates "picks, no shared deck, no per-person deck" without throwing. If the R4 repair would build their decks, that's the outcome under Open question 1 (a).
- **Deploy order:** `npx supabase db push` before merge. The migration has to be compatible with the running code (additive columns).

## Assumptions
- **A1:** Results (matches and near-misses) list cards in catalogue order, the same for both people. Listing "creator's deck, then guest's" would let the guest work out which of their own cards were also in the creator's deck. Legacy decks are already in catalogue order, so they don't change.
- **A5:** The done screen is the same in round 1 and round 2 (R13). Different copy per round would add nothing the person doesn't already know.

## Open questions
1. **In-flight sessions vs the general repair (D11).** The repair in R4 (build a missing deck on the next load, needed for new sessions whose build fails) can't tell an in-flight session from a new one with a failed build. So "do nothing" in practice means those participants get their own deck and carry on, instead of stalling.
   - (a) Accept that: no migration, no special-case code; they either resume under the new rules or, at worst, wait and expire. **Recommended:** simplest, and safe either way.
   - (b) Make them stall on purpose: tell them apart with a "created before deploy" cutoff and skip the repair for them. That's extra code that only matters for 7 days.
   - (c) Drop the R4 repair altogether. A failed build would then leave new sessions stuck too. Not recommended.
2. **Status line wording on the done screen** (other person joined, not finished). It must fit someone still picking, swiping, or who hasn't tapped Start yet.
   - (a) "They haven't finished yet." **Recommended:** true in every case, says nothing about what they're doing.
   - (b) "They're still swiping." Your suggestion, but it's untrue while they're picking or haven't started.
   - (c) "Waiting for the other person to finish…" (today's waiting copy).
3. **Nudge alongside the status line.** You listed the nudge with the share link (guest not joined). Should the "Nudge them" button ("I'm done, your turn: <link>") also show once the guest has joined?
   - (a) Yes, status line plus Nudge them. **Recommended:** that's the case where a reminder helps most (D7).
   - (b) No, status line only once they've joined.

## History
- 2026-11-15 draft written from the user's decisions D1–D9.
- 2026-11-15 revised with the user's answers: D10 (principle 3 as a second named exception), D11 (in-flight sessions: no migration or special handling, must be safe until expiry; R22, AT40 rewritten), D6 revised (non-blocking start screen with share link and "Start"; done screen shows the share link or a neutral status line; R1, R14, R15, R16, AT1, AT3, AT26 updated, AT44 and AT45 added), D13 (other device accepted, "on this browser" copy), D14 (results nudge for the last finisher), D15 (round-2 line, no new screen). Assumptions A2, A3, A4, A6 became decisions. Old open questions removed; three new ones.
