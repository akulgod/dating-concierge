# Shared-link profiles: friends fill in their own interests

Status: draft <!-- draft → approved (user only) → building → shipped -->
Slug: shared-link-profiles
Build order: owner's build order 9 of 10 (GitHub issue #21)
Depends on: group-profiles PR 1 and PR 2 (Friends & groups at `/account/profiles`, friend profiles of a name plus 1 to 6 places chips, the 20-friend limit, Plan for friends copying chip ids into a solo session's unnamed mix-in sets), accounts (identity, account area, deletion R30/R33, R4 "nobody can learn whether another person has an account"), My interests (the 6 places chips and tap-to-pick tiles), plan-swap (D1 and R13: the results screen never promises that the plan updates), my-plans (share controls reused for a link), core-loop (unguessable codes).

## Summary
On Friends & groups, an account holder can tap **Ask a friend**, type the friend's name, and get a **friend link** to send however they like. The friend opens it with no account, taps the interests they enjoy (the same 6 chips) and saves. That **automatically adds** a friend profile, named as the holder typed it, to the holder's Friends list. While the link is valid the friend can open it again and change their picks, and the profile changes with them. The next **Plan for friends** uses the friend's latest picks.

Proposed v1 deliberately does **not** change a plan that already exists. A session copies chip ids at create and erases them once its deck or pool is decided, so there's nothing to update without linking sessions to profiles (*Privacy & safety review*). Issue #21 holds three features: v1 is the friend link; plans that change after they're made, and links between two accounts, are under *Later* or *Out of scope*.

The issue's premise "matching what the plan screen promises in #4" doesn't hold: the plan screen shows no such promise (plan-swap D1, R13), and this spec keeps it that way.

## Decisions (user, 2026-12-03, on the first draft's open questions)
- **D1 Friends give their interests on a link page with no account (Q1 option a).** The friend taps chips, and that becomes a friend profile in the holder's list. No sign-in, no cookie; the link is the only key. Accounts are never linked to each other, and no session guest is added to anyone's profiles. Replaces old A7.
- **D2 Only future plans use changed interests (Q2 option a).** The next Plan for friends copies the friend's latest picks; a plan already made never changes, and no session references a profile or link. The issue's "replace tiles silently or ask the owner first" doesn't arise in v1. Replaces old A8.
- **D3 The holder sees the friend's picks, read-only (Q3 option a).** The row shows the picks marked "Filled in by them". The holder can rename or delete it but never change its interests, even after the link ends. The link page tells the friend the sender sees their picks. Replaces old A4.
- **D4 A friend link works for 30 days and can be reused (Q4 option a).** Within the 30 days the friend can save any number of times (within the rate limit). The link is shown once and stored hashed. The holder can make a new link (ending the old one) or stop it at any time. Replaces old A2.
- **D5 "Remove my answers" deletes the profile and ends the link (Q5 option a).** It deletes the whole row (filled or waiting) from the holder's list, with no empty or ghost row. The holder can infer the removal; that's accepted. Replaces old A6.

## Problem & users
- **Account holder:** saves friend profiles today by guessing each friend's interests and tapping them in by hand (group-profiles R5). Those guesses go stale, and the friend has no say.
- **Friend (the invitee):** a person the holder knows. They have no account and may never have used the app. They get a link from the holder in a chat. They're the person whose data this collects, so they're told plainly who will see it and can take it back.
- **Creator, guest, visitor of a session:** not users of this feature. Nothing about sessions changes.
- **Anyone else holding a forwarded friend link:** sees the same page as the friend (the link is the only key). The design keeps what they can see or do small (A5, R10).

What goes wrong today: there's no way for a friend to say what they like except joining a session link and picking there, and those picks vanish with the session (by design: principles 1 and 5).

## Scope
**In scope (v1)**
- "Ask a friend" on Friends & groups: name the friend, get a friend link, share it with the existing share controls.
- A waiting row in the Friends section until the friend answers; "New link", "Stop link" and Delete on link rows.
- The friend link page: a tap-to-pick of the 6 places chips, Save, and "Remove my answers". No account, no cookie.
- Saving from the link creates the friend profile in the holder's account, or replaces its interests on later saves.
- A "Filled in by them" mark on profiles a friend filled in; the holder can't edit those interests (A4).
- Plan for friends uses filled profiles exactly like any friend profile (chip ids copied at "Next", as today).

**Out of scope** (this feature)
- Any change to a session, its deck, pool, results, "Your plan" or plan swaps after create. No session ever references a profile or a link (accounts R3, group-profiles R14).
- Any copy on a session screen promising that a plan updates (plan-swap R13 stays).
- Friend accounts: linking a friend's account or their My interests to the holder's account. My interests stays never used in a session and visible only to its holder.
- Adding a session's guests (their picks) to anyone's profiles.
- Links for group profiles (one answer per link; several people overwriting one group's interests makes no sense in v1).
- Links for friend profiles the holder already made by hand (A3).
- Showing the friend's name, the holder's name or email, or anything about the holder's account on the link page.
- Notifications of any kind ("Sam answered"), email, or timestamps of the friend's saves.
- Free text on the link page (would need its own OpenAI exception).

**Later**
- Plans that update before they're decided: a Plan for friends session whose creator hasn't submitted picks yet picks up a friend's changed interests. Needs a session-to-profile reference, which the current rules forbid (Q2).
- Re-planning a decided plan from changed interests (new pool, new swipes) and the issue's "replace tiles silently or ask the owner first".
- Asking a friend to fill in a profile the holder already made by hand.
- Friend links in invite sessions ("Sam can't swipe, use Sam's link answers").
- Friend accounts that share their My interests with chosen holders.

## User stories
- As an account holder, I want to send a friend a link so that they tell me what they like instead of me guessing.
- As an account holder, I want the friend to show up in my Friends list once they answer, without me copying anything.
- As a friend, I want to tap a few things I enjoy without making an account, knowing exactly who sees them.
- As a friend, I want to change my answers later, or take them back.
- As an account holder, I want my next plan for friends to use what they told me most recently.
- As anyone using a session, I want sessions to work exactly as before.

## Requirements

**Asking a friend (holder, on Friends & groups)**
- **R1** A signed-in holder must see an "Ask a friend" button (proposed copy) in the Friends section of Friends & groups. It's not available while selection mode or the setup is open (as Add, group-profiles R17).
- **R2** Tapping it asks for a name only. The name follows group-profiles R6 exactly (1 to 30 characters after trimming, no control characters, `<`, `>`, `@`, `http`, `www.` or 7+ consecutive digits) and must be unique, ignoring case, among the holder's friend profiles and waiting asks. A refused name saves nothing.
- **R3** A waiting ask counts toward the 20-friend limit (group-profiles R8). A holder can have at most 5 waiting asks at once. Creating a sixth must be refused with "You can have 5 friends waiting at a time." (proposed copy), with nothing saved.
- **R4** On success the screen must show the friend link once, with the existing share controls (copy link, and share where the device supports it) and the share text in *Proposed copy*. The link can't be shown again later: the server keeps only a one-way hash of its code (A2). The page title, URL and history never contain the code, the name or a profile id.
- **R5** A friend link must be `https://<app host>/f/<code>` (A1), where the code is unguessable (at least 12 characters from `[A-Za-z0-9]`, the same generator as session codes), with no query string or fragment. It's valid for **30 days** from when it was made.
- **R6** Until the friend first saves, the Friends section must list the ask as a row "<name> · Waiting for their answers" (proposed copy) in the usual name order. A waiting row offers "New link" and Delete only. It isn't selectable in Plan for friends.
- **R7** Once the friend has saved, the row is an ordinary friend profile showing "<name> · <interest labels> · Filled in by them" (proposed copy). It offers rename (the R2 name rules), "New link" while no link is valid, "Stop link" while one is valid, and Delete. The holder cannot change its interests (A4).
- **R8** "New link" must make a new friend link (R4, R5) and end any earlier link for that row at once. "Stop link" must end the link at once; the profile and its interests stay. Delete (group-profiles R10 confirmation) removes the row and ends its link.
- **R9** The holder must never see when, how often or from where the friend opened or saved the link. The only signs are the row changing from waiting to filled, and its interests.

**The friend link page (anyone holding the link)**
- **R10** Opening a valid link must show, with no account, sign-in or cookie:
  - a heading and consent text (proposed copy) saying that a friend asked what they enjoy, that the friend who sent the link will see their picks under the name the friend chose, that the picks are used to suggest plans, and that they can change or remove them with this link for as long as it works;
  - the 6 places chips as tap-to-pick tiles, **none pre-selected** even after an earlier save (A5);
  - "Save" and "Remove my answers".

  It must show nothing else: no name, no interests saved before, nothing about the holder or their account, no bottom nav, no link to the account area.
- **R11** Saving 1 to 6 distinct known chips must, in one operation:
  - for a waiting ask: create a friend profile in the holder's account with the holder's chosen name and those interests;
  - for a filled profile: replace its interests.

  The page then shows "Thanks, your picks are saved. You can change them with this link until <date>." (proposed copy; the link's expiry date, no time).
- **R12** A save with 0 chips, more than 6, a duplicate or an unknown id must be refused, with nothing changed and "Pick at least one." shown for 0.
- **R13** A link accepts at most **10 saves and removals per hour**. Past that, the page shows "Too many tries. Try again later." (proposed copy) and nothing changes.
- **R14** "Remove my answers", after a confirmation ("Remove your answers? Your friend's list will no longer include them, and this link will stop working."; proposed copy), must delete the friend profile (or the waiting ask) from the holder's account and end the link, in one operation (A6). The page then shows "Your answers are removed." (proposed copy).
- **R15** An unknown, malformed, expired, stopped or replaced code, or a link whose profile or account was deleted, must show one and the same screen, "This link doesn't work any more. Ask your friend for a new one." (proposed copy), with the same status and response shape. A save or removal posted with such a code changes nothing and shows that same screen.
- **R16** The link page and its actions must never read the account sign-in (the `acct*` cookies don't reach `/f/…`) or any session cookie, never set a cookie, and never create or touch a session. Responses are `private, no-store` and the page asks not to be indexed.

**Plans**
- **R17** Plan for friends must treat a filled profile like any other friend profile: its interests at the moment of "Next" are copied into the session as an unnamed set (group-profiles R18, R19). A later change by the friend never changes a session already created.
- **R18** Friends & groups must show one line under the Friends heading while the holder has at least one link row: "When a friend changes their picks, your next plan uses them. Plans you've already made don't change." (proposed copy). No session screen gains any copy about friends, interests, links or updates (plan-swap R13 holds).

**Privacy handling**
- **R19** Link codes, friend names and interests saved through a link must never be logged (server logs, error messages, `logEvent` payloads, Postgres errors quoting a row), sent to analytics, OpenAI or Google Places, or written into any session, participant, pick, pool, swipe, My Plans or llm-call-log record (except as unnamed chip ids through Plan for friends, as today). Only fixed event names are logged: `profile_link_create_failed`, `profile_link_save_failed`, `profile_link_load_failed`.
- **R20** Analytics must report the link page as `/f/[code]`, never the code, as session links are masked.
- **R21** Deleting the account must delete its asks, links, link-filled profiles and link rate-limit records in the same operation (accounts R33). Deleting a profile deletes its link.
- **R22** An ended link (expired, stopped or replaced) must keep no usable code: its hash is deleted when it's replaced or stopped, and the daily cleanup deletes expired ones within a day of expiry. A waiting ask whose link has expired stays as a waiting row (holder can make a new link or delete it). Rate-limit records are purged after an hour.
- **R23** A holder must only ever see, rename, re-link or delete their own rows. Any request naming another account's row changes nothing and gets the "not found" response (group-profiles R12).

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Friend's name (may be a real third-party name) | Holder types it at "Ask a friend" | The holder only, on Friends & groups (owner for password testers, group-profiles U8). **Never shown on the link page.** | Until the holder deletes the row, the friend removes their answers, or the account is deleted |
| Friend's interests (1 to 6 chip ids) | The friend, on the link page | The holder, on Friends & groups. Not shown back on the link page. | Same as the name |
| "Filled in by them" flag | System | The holder | Same as the name |
| Link code | Generated at "Ask a friend" / "New link" | The holder, once, at creation; whoever the holder sends it to | Only a one-way hash is stored; deleted on New link, Stop link, Remove, Delete, or by cleanup within a day after the 30-day expiry |
| Link expiry date | System | The holder (no), the friend (shown after a save) | With the link |
| Link rate-limit records (link reference and time) | Each save or removal | Nobody | Purged after an hour |
| Interest sets copied by Plan for friends (unnamed chip ids) | Unchanged from group-profiles | Unchanged | Unchanged (erased when the deck or pool is decided) |
| Request metadata (IP, user agent, path with code) | Vercel platform request logs | Owner via Vercel dashboard | Vercel's retention (about 1 hour on Hobby), as for session links |

Not collected: the friend's name typed by the friend, contact details, account, cookie, device id, location, timestamps of the friend's visits shown to anyone.

## Privacy & safety review
1. **No personal data.** **Conflict, needs a new exception.** The friend's interests are collected from a person who isn't an account holder and stored in someone else's account, under a name that person didn't type. Mitigations: chips only (6 coarse, non-sensitive interests); explicit notice on the page before saving (R10); the friend can remove them (R14); no name, contact or identifier is collected from the friend (R10, R16). Proposed CLAUDE.md text:
   > Exception (shared-link-profiles): a signed-in holder can create a friend link on Friends & groups for a friend profile named by the holder. The link (`/f/<code>`, 30 days, stored hashed) lets anyone holding it, without an account or cookie, save 1 to 6 places chip ids as that friend's interests, replace them, or remove the profile. The page tells them the sender sees their picks. It never shows the name, earlier picks or anything about the holder. Saved interests live only in the holder's account-owned profile (cascade on account deletion) and are used only as unnamed chip ids by Plan for friends. Nothing about a link reaches a session.
2. **Nobody sees anyone else's individual swipes.** Complies. No swipes involved. Note the friend's picks *are* shown to the holder: they're interests the friend chose to share after notice, not swipes in a session.
3. **Results only after everyone finishes.** Complies. Sessions are untouched (R17).
4. **Unguessable links; exact group size; visitor sees only the occasion.** Complies by analogy. Friend links use the session code generator (~71 bits), are stored hashed, and every failure looks the same (R15). They add no seat to any session.
5. **Short retention.** Profiles are already a known exception (group-profiles). New: link hashes live at most 30 days plus up to a day; rate-limit records an hour. No change to session retention.
6. **Server-only data access.** Complies. The new records get RLS with no policies and pgTAP tests. **New direction:** an anonymous public route writes into account-owned data. It must never read the sign-in (R16), and the only thing that ties a request to an account row is the hashed code. Accounts R3 ("no session record references an account") is unaffected, since no session is involved. Session code never imports link code (scan).
7. **Analytics cookieless and URL-masked.** Complies with one change: `maskAnalyticsUrl` must also mask `/f/<code>` (R20). No custom events.

**Accounts R4 (nobody can learn whether another person has an account):** a friend link tells its recipient that the sender uses this app with an account. The sender chose to send it, so this is the sender's own disclosure; the page itself names no one (R10). Recorded as a clarifying note on R4, not a weakening.

**Group-profiles R5 to R9:** amended for link-filled profiles: the holder can't edit their interests (R7). Waiting asks are a new row state that counts toward the 20-friend limit (R3).

**Plan-swap R13 / AT20:** unchanged and still binding. This spec explicitly doesn't add the issue #4 promise to the results screen; the honest line lives on Friends & groups instead (R18).

**The issue's "plans update" half, and why v1 doesn't do it:**
- A Plan for friends session stores unnamed chip-id sets and erases them when the deck or pool is decided (`set_participant_deck`, `decide_pool_*`). Changing a session afterwards would require a session to know which profile each set came from. That is a session-to-account reference that accounts R3 and group-profiles R14, R19 and the separation scans forbid.
- Changing a decided plan would also mean a new deck or pool after the creator has swiped, new Google and OpenAI calls, and results that change after they're final (principle 3's spirit). That's a separate feature with its own privacy review (Q2).

**Before-leaving-beta legal review list (additions):**
- Collecting a non-account holder's interests through a link, with notice on the page as the only consent.
- "Remove my answers" works only while the link is valid. After that the friend can't reach their data and must ask the holder.
- Owner access to password testers' link-filled profiles (extends group-profiles U8). Friends filling in a tester's link aren't told the owner can see their picks.
- Whether the link page needs the Terms and Privacy pages (D28 launch blocker) before it's sent to people who aren't testers. Friend links reach friends of testers, as session links already do.

Abuse scenarios considered:
- **Profiling or tracking a friend:** the holder sees only 6 coarse chips and the waiting/filled state. No visit times, counts, IP or device (R9). The holder can't tell when the friend changed their picks except by watching the list.
- **Forwarded link:** whoever holds it can overwrite or remove the friend's picks. They see no name and no earlier picks (R10, A5), so a forwarded link leaks nothing about the friend. Accepted: the harm is a wrong or missing friend profile in the holder's list.
- **Stranger posing as a friend:** someone could send a link to a person they barely know to learn 6 interests. The page warns that the sender sees the picks (R10). Accepted.
- **Harassment through repeated links:** the app sends nothing; the holder must send each link themselves. At most 5 waiting at once (R3). A friend can ignore it.
- **Retaliation after removal:** when a friend removes their answers, the row disappears from the holder's list, so the holder can infer it. Accepted; the alternative (keeping a ghost row) keeps data the friend asked to remove.
- **Enumerating links or accounts:** codes are unguessable and stored hashed; every failure gives the same screen (R15); another account's rows answer "not found" (R23).
- **Locating someone:** no location is collected. Vercel's platform logs hold IP addresses for every request, as for session links.
- **Name injection or a name leaking:** the holder-typed name follows group-profiles R6 and is never shown on the link page (R10).
- **Link in the wrong chat (catfishing-style confusion):** the page shows no name, so a friend can't tell who sent it from the page alone. That's the cost of not leaking the name (A5); the share text comes from the holder.

## Acceptance tests
**Holder**
- **AT1** (R1, R2, R4, R5, R6) Given a signed-in holder on Friends & groups, When they tap "Ask a friend", type "Sam" and confirm, Then the link `https://<host>/f/<12+ char code>` shows with copy and share controls, the URL and title are unchanged, and the Friends section lists "Sam · Waiting for their answers". After a reload the row is still there and the link isn't shown again.
- **AT2** (R2) Given friend profile "Sam" or a waiting ask "sam", When the holder asks for "SAM", Then it's refused and nothing is saved. And `sam@x.io`, `Sam 0712345` and a 31-character name are refused; "Zoë" is accepted.
- **AT3** (R3) Given 5 waiting asks, When the holder asks a sixth, Then "You can have 5 friends waiting at a time." shows and nothing is saved. Given 19 friend profiles and 1 waiting ask, When the holder asks another, Then "You can save up to 20 friends." shows.
- **AT4** (R6, R17) Given a waiting ask "Sam" and a filled profile "Alex", When the holder taps "Plan for friends", Then Alex is selectable and Sam isn't.
- **AT5** (R7) Given Sam has saved Eat and Games through the link, When the holder loads Friends & groups, Then the row reads "Sam · Eat, Games · Filled in by them", offers rename, "Stop link" and Delete, and offers no way to change the interests. A hand-crafted post changing Sam's interests from the holder is refused and leaves Eat and Games.
- **AT6** (R8) Given Sam's link is valid, When the holder taps "New link", Then a new link shows, and the old link shows the doesn't-work screen. When the holder taps "Stop link", Then the new link shows that screen too, and Sam's profile still reads Eat, Games.
- **AT7** (R8, R21) Given Sam's link is valid, When the holder deletes Sam (after the confirmation), Then the link shows the doesn't-work screen.
- **AT8** (R9) Given Sam saved three times, When the holder views Friends & groups, Then no time, date, count or device of Sam's saves appears anywhere on the screen or in its data sent to the browser.
- **AT9** (R18) Given a holder with one link row, Then the line "When a friend changes their picks, your next plan uses them. Plans you've already made don't change." shows under Friends. Given none, it doesn't.

**Friend**
- **AT10** (R10, R16) Given a valid link opened in a browser with no cookies, Then the page shows the heading, the consent text, the 6 chips with none selected, "Save" and "Remove my answers", and no name, no nav and no account link. And no `Set-Cookie` header is sent, the response is `private, no-store`, and the page has a noindex directive.
- **AT11** (R11) Given a waiting ask "Sam", When the friend picks Eat and Games and saves, Then "Thanks, your picks are saved. You can change them with this link until <date>." shows with the date 30 days after creation, and the holder's list shows "Sam · Eat, Games · Filled in by them".
- **AT12** (R10, R11) Given Sam saved Eat and Games, When the link is opened again, Then no chip is pre-selected. When the friend saves Parks, Then the holder's row reads "Sam · Parks · Filled in by them".
- **AT13** (R12) Given the link page, When it's posted with 0 chips, 7, a duplicate or `bowling`, Then each is refused and the holder's row is unchanged; 0 shows "Pick at least one."
- **AT14** (R13) Given a valid link, When 10 saves are made within an hour, Then all succeed; the 11th shows "Too many tries. Try again later." and changes nothing; after the hour, a save succeeds.
- **AT15** (R14) Given Sam's filled profile, When the friend taps "Remove my answers" and confirms, Then "Your answers are removed." shows, Sam is gone from the holder's list, and the link shows the doesn't-work screen. And Cancel on the confirmation changes nothing.
- **AT16** (R14) Given a waiting ask, When the friend removes their answers, Then the waiting row is gone too.
- **AT17** (R5, R15) Given a link made 30 days minus 1 minute ago, When it's opened, Then the chips show. Given 30 days plus 1 minute, Then the doesn't-work screen shows and a save posted with that code changes nothing.
- **AT18** (R15) Given a random 12-character code, a 3-character code, a stopped code, a replaced code and a code whose holder deleted their account, When each is opened and when a save is posted with each, Then every response has the same status, body and headers apart from unavoidable framework noise.
- **AT19** (R16) Given a browser signed in to an account and holding a session cookie, When it opens and saves on a friend link, Then the request to `/f/…` carries no `acct*` or `p_*` cookie, and no session is created or changed. And source scans show the link route never imports `src/lib/auth` or session code.

**Plans and sessions**
- **AT20** (R17) Given Sam filled Eat, When the holder runs Plan for friends with Sam and taps Next, and Sam then changes to Parks before Where is submitted, Then the session gets Eat. And after the session's pool is built, Sam changing again changes nothing in that session (pool, deck, results, "Your plan").
- **AT21** (R17) Given Sam changed to Parks, When the holder starts a new Plan for friends with Sam, Then that session's mix-in set is Parks.
- **AT22** (R18) Given the source, When the copy tests run, Then results, "Your plan" and plan-swap copy still don't match `/interest|profile|invitee|we'll change|\bupdate/i` (plan-swap AT20).

**Privacy and data**
- **AT23** (R4, R19, R20) Given every create, save, remove and failure path, When server logs, `logEvent` calls, analytics payloads and browser history are inspected, Then no code, name or chip id appears; analytics shows `/f/[code]`. And a forced database error on save logs only `profile_link_save_failed`.
- **AT24** (R4, R22) Given a link was made, When the database is inspected, Then only a hash of the code is stored. Given it's replaced or stopped, Then that hash is gone at once. Given it expired 25 hours ago and `db:cleanup` ran, Then its hash is gone and a waiting ask's row remains.
- **AT25** (R13, R22) Given rate-limit records older than an hour, When `db:cleanup` runs, Then they're deleted.
- **AT26** (R21) Given a holder with a waiting ask, a filled profile, a valid link and rate-limit records, When they delete their account, Then all of them are gone in the same operation, and another account's rows are untouched.
- **AT27** (R23) Given holders A and B, When A posts rename, New link, Stop link or Delete naming B's row, Then B's row is unchanged and A gets the same response as for a random id.
- **AT28** (R16, R19) Given the source, When the separation scans run, Then session code, setup, `src/lib/llm`, `src/lib/places` and My Plans code never reference link modules or records; the new tables have no grants for `anon`/`authenticated` (pgTAP).
- **AT29** (R1) Given Plan for friends selection mode or the setup is open, Then "Ask a friend" isn't available.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1 | AT1, AT29 |
| R2 | AT1, AT2 |
| R3 | AT3 |
| R4 | AT1, AT23, AT24 |
| R5 | AT1, AT17 |
| R6 | AT1, AT4 |
| R7 | AT5 |
| R8 | AT6, AT7 |
| R9 | AT8 |
| R10 | AT10, AT12 |
| R11 | AT11, AT12 |
| R12 | AT13 |
| R13 | AT14, AT25 |
| R14 | AT15, AT16 |
| R15 | AT17, AT18 |
| R16 | AT10, AT19, AT28 |
| R17 | AT4, AT20, AT21 |
| R18 | AT9, AT22 |
| R19 | AT23, AT28 |
| R20 | AT23 |
| R21 | AT7, AT26 |
| R22 | AT24, AT25 |
| R23 | AT27 |

## Proposed copy
- Button: "Ask a friend"; name prompt: "Who are you asking?" with hint "A first name or nickname is enough. They won't see it."
- After creating: "Send this link to Sam. It works for 30 days." with the share controls.
- Share text: "What do you enjoy doing? Tap a few things so I can plan stuff we'll both like: <link>"
- Waiting row: "<name> · Waiting for their answers"; filled row tag: "Filled in by them"
- Row buttons: "New link", "Stop link", "Rename", "Delete"
- Limit: "You can have 5 friends waiting at a time."
- Friends line: "When a friend changes their picks, your next plan uses them. Plans you've already made don't change."
- Link page heading: "A friend wants to know what you enjoy"
- Link page consent text: "Tap the things you like doing. The friend who sent this link will see your picks and use them to suggest plans. You don't need an account. You can change or remove your picks with this link while it works."
- Save: "Save"; success: "Thanks, your picks are saved. You can change them with this link until 2 January."
- "Remove my answers"; confirmation: "Remove your answers? Your friend's list will no longer include them, and this link will stop working." with "Remove" (danger variant) / "Cancel"; done: "Your answers are removed."
- Errors: "Pick at least one." / "Too many tries. Try again later." / "This link doesn't work any more. Ask your friend for a new one."

## Assumptions
- **A1:** The link page lives at `/f/<code>`, outside `/s` and `/account`, so neither session nor sign-in cookies reach it. A path choice, not put to the user.
- **A2:** The link is shown once and stored only hashed, like save and move codes. Losing it means "New link". (Q4)
- **A3:** v1 links only new friends made through "Ask a friend", not existing hand-made profiles or group profiles. Keeps one owner of each profile's interests.
- **A4:** A link-filled profile's interests belong to the friend: the holder can rename or delete it but not change its interests, even after the link ends. (Q3)
- **A5:** The link page never pre-selects earlier picks and never shows the name, so a forwarded link leaks nothing. The friend re-taps their picks each time. (Q3)
- **A6:** "Remove my answers" deletes the whole row from the holder's list rather than leaving an empty or ghost row. (Q5)
- **A7:** The friend needs no account and the page sets no cookie; the link itself is the only key. (Q1)
- **A8:** v1 never changes a plan that already exists; "updates" means the next Plan for friends uses the latest picks. (Q2)

## Open questions
Asked one at a time, most scope-defining first.

1. **How does a friend give their interests?** The issue says "creates an interests profile through a shared link"; that could mean a no-account page or the friend's own account.
   - a) **(Recommended)** A link page with no account: the friend taps chips, and that becomes a friend profile in your list. Smallest, works for anyone, and keeps accounts never linked to each other. The friend can't reuse their answers across different holders.
   - b) The friend signs in (Google) and their My interests is linked to your Friends list and kept in sync. Reuses My interests but breaks accounts R4 (accounts linked to each other), only works for Google testers while the OAuth app is in Testing mode, and is a much bigger spec.
   - c) Guests who join one of your sessions are added to your friends from their picks. Breaks accounts R3 (sessions never reference accounts) and the guests' expectation that picks vanish with the session.

2. **What does "the plan updates when they change their interests" mean for v1?**
   - a) **(Recommended)** Only future plans: your next Plan for friends uses their latest picks; a plan already made never changes. Needs no session changes and keeps sessions free of any profile link. The issue's "replace silently or ask first" doesn't arise yet.
   - b) Plans not yet decided pick up changes (before you submit your own picks). Needs each session to remember which profile each set came from, a new session-to-account link that today's rules forbid, for a window that is usually a few minutes.
   - c) Decided plans re-plan: a new pool or deck and new results when a friend changes. Changes results after they're final, re-runs Google and OpenAI, and needs the "silently or ask first" decision. A separate feature.

3. **What can you see of a friend's answers?** (Also decides whether you can edit them.)
   - a) **(Recommended)** You see their picks on the row, marked "Filled in by them", and can't edit them; the page tells the friend you'll see them. Simple, honest, and you can still check the plan makes sense.
   - b) You see their picks and can edit them too (your edit and their next save both win in turn). Flexible, but the friend's answer can be silently overruled.
   - c) Their picks are hidden from you and used only inside Plan for friends. More private, but you can't tell why a plan came out as it did, and the friend's data is still in your account.

4. **How long does a friend link work?**
   - a) **(Recommended)** 30 days, re-usable for changes in that time, shown once; you can make a new one or stop it at any time. Long enough to update, short enough that old links in chats die.
   - b) One save only, then the link dies. Simplest and safest, but the friend can never update, which is half of the issue.
   - c) Until you delete the profile or stop the link. Most convenient, but a link sitting in a group chat keeps working indefinitely for anyone who finds it.

5. **What can the friend take back?**
   - a) **(Recommended)** "Remove my answers" on the link page deletes the friend from your list and ends the link. Gives the friend a real erasure route (on the legal review list), at the cost that you can tell they removed it.
   - b) "Remove my answers" clears only the picks, and the row goes back to "Waiting". Hides the removal a little, but keeps a named row the friend asked to be rid of.
   - c) No removal; the friend asks you to delete it. Simplest, but the friend has no direct control over data about them.

## History
- 2026-12-03 draft written (GitHub issue #21; v1 = friend link only, sessions unchanged)
