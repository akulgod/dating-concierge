# Core loop: create, share, swipe, match

Status: shipped <!-- draft → approved (user only) → building → shipped -->
Slug: core-loop
Build order: #1
Depends on: nothing (first feature)

## Summary
Two people decide what to do together by swiping the same deck of activity cards on their own phones. Person A starts a session and shares a link. Person B opens it, with no account or install. Each swipes through about 25 activities, liking or passing on each. Once both have finished, they see the activities they both liked. If there are none, they see the ones they nearly agreed on. This milestone proves the loop is fast and fun before we add real venues, location or live matching.

## Problem & users
Two people (friends, a couple, roommates) keep going back and forth on "what should we do?". Asking out loud makes people defer to each other, and planning apps feel like filling in forms.

Roles:
- **Creator**: starts the session and shares the link.
- **Guest**: opens the link and joins.
- **Visitor**: anyone else who opens a link, for example a third person or someone with an expired link.

There are no accounts. A person is identified only as a participant in one session, on the browser they used.

## Scope
**In scope**
- Start a session from the landing page; get a share link (copy, plus the native share sheet where available).
- Join via the link without signing up.
- Swipe a fixed deck of ~25 generic activities (like / pass), same cards and order for both.
- Waiting screen until the other person finishes.
- Results: mutual likes; if none, near-misses (liked by one person) and "Swipe again".
- Mobile-first web UI that also works on desktop.

**Out of scope** (this feature)
- Real venues, location, maps, prices, opening hours, showtimes, live APIs.
- Live "It's a match!" while swiping; any realtime connection.
- Accounts, names, profiles, history, sessions with more than 2 people.
- Filters, categories to pick, ranking or recommendations.
- Undo, editing swipes after finishing, chat, notifications (email/SMS/push).
- Booking or "pick one for us" randomizer.

**Later**
- Live match pop-ups (milestone 2 candidate).
- Real activities by location (places, movies, events).
- Choosing a deck/category mix before starting; "pick one for us".
- "Swipe again" with the same partner without re-sharing a link.

## User stories
- As a creator, I want to start a session in one tap and send the link in my usual chat app, so that we can decide without either of us installing anything.
- As a guest, I want to open the link and start swiping immediately, so that it feels like a game, not a sign-up.
- As either person, I want to swipe quickly through clear, fun cards, so that I can say what I'm up for without overthinking.
- As either person, I want to see what we both liked once we're both done, so that we can pick something together.

## Requirements
- **R1** A visitor can create a session from the landing page in one action, with no sign-up. They become that session's creator.
- **R2** After creating, the creator sees a share link and can copy it. On devices that support it, they can also open the native share sheet. They can start swiping before the guest joins.
- **R3** The share link contains a random code of at least 10 characters from a 62-character alphabet. It must not be guessable from other links or from the time it was created.
- **R4** The first person, other than the creator, to open a valid link and tap "Join" becomes the guest. Joining takes no more than one tap after the page loads.
- **R5** A session has exactly 2 participants. Once a guest has joined, anyone else opening the link sees a "This session is full" screen and cannot see the deck, swipes or results.
- **R6** A participant is remembered on the browser they used. Reopening the link on that browser returns them to where they left off: swiping at the next unswiped card, waiting, or results. Opening the link in a different browser or device does not grant access to their participant.
- **R7** Each session has a fixed deck, chosen when the session is created: the ~25 active activities in curated order. Both participants see exactly that deck in that order, even if the activity catalogue changes later.
- **R8** Each card shows an emoji or image, a title, a category, and a description of at most 80 characters. A participant can like or pass a card by swiping right or left, and also with like/pass buttons (for accessibility and desktop).
- **R9** Each like or pass is saved on the server as it happens, so closing the tab loses at most the card in progress.
- **R10** A participant has finished once they have swiped every card in the deck. Finished participants cannot change their swipes.
- **R11** A participant who has finished while the other hasn't sees a waiting screen. It updates within 5 seconds of the other person finishing, without a manual refresh. If the guest hasn't joined yet, the waiting screen shows the share link again.
- **R12** Results are shown only when both participants have finished. Neither person can see the other's swipes before then.
- **R13** The results screen lists every activity both liked (matches), in deck order.
- **R14** If there are zero matches, the results screen says so and lists near-misses (activities exactly one person liked, in deck order). It doesn't say which person liked them. It also offers "Swipe again".
- **R15** "Swipe again" creates a new session with the person tapping it as creator, and shows its share link.
- **R16** A session expires 7 days after creation. Opening an expired link shows "This session has expired" and a button to start a new one. It shows no deck, swipes or results.
- **R17** Opening a link with an unknown code shows a "link not found" screen and a button to start a new session.
- **R18** No personal data is collected: no names, email, phone, location or account. The only stored data is session, participant and swipe records, plus a random participant token held in the browser.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Session (code, created/expiry time, deck) | Created by system | Its 2 participants (deck); anyone with link sees only "join/full/expired" | Deleted with swipes after expiry (see A3) |
| Participant (role, finished time, token hash) | System, on create/join | Server only; the browser holds the raw token | Same as session |
| Swipe (participant, activity, liked) | Participant | Server only until both finish; then both participants see the aggregate (matches / near-misses), never per-person swipes | Same as session |
| Activity catalogue | Us (curated) | Everyone | Permanent |

## Privacy & safety review
<!-- CLAUDE.md has no formal principles yet; reviewed against the obvious ones. -->
1. **Data minimisation:** no personal data (R18). Participants are anonymous random tokens.
2. **No one sees another's individual swipes:** results show only the overlap (R13). Near-misses don't say who liked what (R14). The point is that you can say "no" without social pressure.
3. **Unguessable links, no third person:** R3, R5. A leaked link can't be used once both people have joined.
4. **Retention:** sessions expire after 7 days (R16), and their data is deleted (A3).
5. **Near-misses are deducible (accepted 2026-11-12).** With exactly two people, an unattributed near-miss list still tells each person what the other liked: everything on it that you didn't like. The user reviewed this at ship time and chose to keep R14 as written.
6. **Safety:** the activities are generic and contain no locations, so the feature can't be used to locate or track anyone.

Abuse scenarios considered:
- A third person gets the link → sees "full" once the guest has joined. **Assumption A4** covers the window before that.
- Someone tries to read the other person's swipes before finishing → blocked by R12, and data access is server-side only.
- Someone guesses codes to find sessions → R3 makes the code space too large to guess.

## Acceptance tests
- **AT1** (R1, R2) Given a visitor on the landing page, When they tap "Start", Then a session is created and they see a share link and a "Start swiping" button, with no sign-up step.
- **AT2** (R2) Given the share screen, When the creator taps "Copy link", Then the full link is on the clipboard and a "Copied" confirmation shows. On a device with native share, a "Share" button opens the share sheet.
- **AT3** (R3) Given 1,000 newly created sessions, Then all codes are unique and each is at least 10 characters from `[A-Za-z0-9]`.
- **AT4** (R4) Given a valid link with no guest yet, When a different browser opens it and taps "Join", Then that browser becomes the guest and sees the first card.
- **AT5** (R5) Given a session with creator and guest, When a third browser opens the link, Then it sees "This session is full" and no deck, swipes or results.
- **AT6** (R6) Given the guest has swiped 10 of 25 cards, When they close and reopen the link in the same browser, Then they see card 11.
- **AT7** (R6) Given a participant's link, When it's opened in a different browser after both have joined, Then it shows "full", not that participant's state.
- **AT8** (R7) Given a session was created, When the activity catalogue is changed afterwards, Then both participants still see the original deck in the original order.
- **AT9** (R8) Given a card, When the participant swipes right or taps the like button, Then it's recorded as liked and the next card appears. Swiping left or tapping pass records a pass.
- **AT10** (R9) Given a participant has just swiped card 5, When they reload immediately, Then card 5's swipe is saved and they see card 6.
- **AT11** (R10) Given a participant has finished, When they try to submit a swipe for any card in that session, Then it's rejected and their swipes don't change.
- **AT12** (R11) Given A has finished and B is on card 20, Then A sees the waiting screen. When B finishes, Then A's screen switches to results within 5 seconds without reloading.
- **AT13** (R11) Given the creator has finished and no guest has joined, Then the waiting screen shows the share link.
- **AT14** (R12) Given A has finished and B hasn't, When A requests results by any route the app exposes, Then A gets the waiting state and no results or swipe data.
- **AT15** (R13) Given A liked cards {1,3,5} and B liked {3,5,7}, When both finish, Then both see matches 3 and 5, in that order.
- **AT16** (R14) Given A liked {1,2} and B liked {3}, When both finish, Then both see "No perfect match" with near-misses 1, 2, 3 and a "Swipe again" button, with no indication of who liked what.
- **AT17** (R14) Given neither liked anything, When both finish, Then they see "No perfect match", an empty-state message instead of near-misses, and "Swipe again".
- **AT18** (R15) Given the results screen, When either person taps "Swipe again", Then a new session is created with them as creator and they see its share link.
- **AT19** (R16) Given a session created 7 days and 1 minute ago, When its link is opened, Then it shows "This session has expired" and a "Start a new one" button. At 6 days 23 hours, it still works.
- **AT20** (R17) Given a link with an unknown code, When it's opened, Then it shows "link not found" and a "Start a new one" button.
- **AT21** (R18) Given the whole flow, Then no step asks for or stores name, email, phone or location.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1 | AT1 |
| R2 | AT1, AT2 |
| R3 | AT3 |
| R4 | AT4 |
| R5 | AT5 |
| R6 | AT6, AT7 |
| R7 | AT8 |
| R8 | AT9 |
| R9 | AT10 |
| R10 | AT11 |
| R11 | AT12, AT13 |
| R12 | AT14 |
| R13 | AT15 |
| R14 | AT16, AT17 |
| R15 | AT18 |
| R16 | AT19 |
| R17 | AT20 |
| R18 | AT21 |

## Proposed copy
- Landing: "Can't decide what to do? Swipe it out." Button: **Start**
- Share: "Send this to the person you're deciding with." Buttons: **Copy link** / **Share** / **Start swiping**
- Join: "Someone wants to decide what to do with you. Swipe through some ideas; you'll only see what you *both* like." Button: **Join**
- Waiting: "Nice. Waiting for the other person to finish…"
- Matches: "You both said yes to:"
- No matches: "No perfect match this time. You were close on these:"
- Full: "This session already has two people."
- Expired: "This session has expired." / Not found: "We couldn't find that link." Button: **Start a new one**

## Assumptions
- **A1:** The deck has about 25 generic activities spread across categories: food & drink, entertainment, active, outdoors, culture, chill. One fixed curated order for everyone.
- **A2:** The creator can swipe before the guest joins.
- **A3:** Expired sessions are deleted by a cleanup job. For milestone 1 that job can be a manual script or a scheduled database job. Until deletion runs, expired sessions still return the expired screen (R16).
- **A4:** Until a guest joins, anyone with the link can claim the guest spot. That's acceptable because the link is only ever sent to one person.
- **A5:** Both people finishing is the only way to see results. There's no "show what we have so far".

## Open questions
None open. Resolved 2026-11-12:
1. Deck size: **25 cards**.
2. Expiry: **7 days**.
3. Card visuals: **emoji on a category colour gradient** (no stock photos).

## History
- 2026-11-12 draft written
- 2026-11-12 approved by user with recommended answers; status set to building
- 2026-11-12 T04–T07 built; near-miss deducibility reviewed and accepted; status shipped (PR). Deploy is T08.
- 2026-11-12 T08 done: deployed to https://dating-concierge-psi.vercel.app/ (Vercel Hobby + Supabase Free); two-phone smoke test passed. Daily `db:cleanup` runs via .github/workflows/cleanup.yml.
- 2026-11-15 async-swipe: "Start swiping" becomes "Start", then picks (R2 otherwise holds); R7 (one fixed deck per session) holds for legacy sessions only; R10–R12 apply per round; R13/R14's "in deck order" becomes catalogue order (async-swipe A1).
- 2026-11-21 plan-setup: Start opens the setup questions (occasion, time) before Where; the join screen shows the occasion for sessions that have one (R4); Swipe again (R15) opens the pre-filled setup instead of creating a session at once.
- 2026-11-21 plan-setup: up to N − 1 guests and full at N (R4, R5); match = like count ≥ ⌈0.7 × N⌉ and near-misses = the top like count below it (R12–R14); pairs unchanged.
- 2026-11-22: R18 ("no account") superseded for account holders only by the accounts spec; sessions still need no account.
