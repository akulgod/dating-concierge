# Group profiles: saved friends and groups, and planning for them

Status: building <!-- draft → approved (user only) → building → shipped -->
Slug: group-profiles
Build order: new (GitHub issue #20; supersedes the "#8 group step" item in my-plans *Later*)
Depends on: accounts (identity, account area, proxy, deletion R30/R33), My interests (the tap-to-pick list of the 6 places chips), bottom-nav (`NAV_ITEMS`, `AppShell`, the BottomNav snapshot, the rule that the nav hides during setup), plan-setup (the setup flow in `src/app/setup`, solo sessions, `createSession`), preferences (picks, per-person curated deck), real-places (the pool build from every person's chips and query, OpenAI ranking labelled person 1 to N).

## Summary
An account holder can save **friend profiles** (a name plus that friend's interests) and **group profiles** (a name plus what the group as a whole enjoys) on a new **Friends** tab, `/account/profiles`, and edit or delete them. From that screen, **Plan for friends** lets them pick up to 5 saved profiles and run the usual setup there, without the "Who's coming?" step. It creates a **solo** session: they make their own picks as usual, and each chosen profile's interests count as if that friend had also picked, in the curated deck and in the place search and pool.

Only unnamed sets of interest ids reach the session, posted with the setup answers. No name, profile id or account reference is ever stored with a session, and session code still never reads the sign-in. The picks screen shows one count-only line.

The request is two shippable slices (U3):
- **PR 1:** profiles and the Friends tab, never used in a session.
- **PR 2:** Plan for friends.

"Invite people by link" is today's share flow from `/` and is not changed.

## Decisions (user, before the first draft; not re-opened)
- **U1 Planning with profiles = a solo session.** Group size 1. The creator picks as usual; each selected profile's saved interests are added as if that friend had also picked (curated deck selection and, in places sessions, the place searches and pool build). The creator swipes alone; solo result rules apply (they see their own likes).
- **U2 Profiles may carry real names** chosen by the holder. They are personal data about third parties who didn't consent. They're stored only in account-owned data tied to the auth user (deleted with the account), shown only to the holder, never sent to OpenAI, Google or analytics, never logged or put in a URL, never stored with a session. Added to the before-leaving-beta legal review list.
- **U3 Two PRs** as in the summary. Requirements below are grouped by PR.

## Decisions (user, 2026-11-28, on the first draft's open questions)
- **U4 Plan for friends starts from the Friends & groups screen (Q1 option b).** The setup runs inside the account area. Nothing is added to the "Who's coming?" step on `/`, and there are no routes crossing from `/` to the account area. Replaces the draft's "Skip the invite" tile, its hand-off code and its rate limit (old R17 to R22).
- **U5 A fourth bottom-nav tab, "Friends" (Q2 option b)**, for `/account/profiles`. Amends bottom-nav R1, R2, R4, R5, R13 and R16 (see R1).
- **U6 A count-only line on the picks screen (Q3 option a)**: "We'll mix in the interests of 2 saved friends and groups." No names.

## Decisions (user, 2026-11-28, plan review)
- **U9** The My interests tab's label becomes "Interests" (in the owner's snapshot refresh) so four labels fit on one line at 320 px. The screen title stays "My interests".
- **U10** The My account tab's label becomes "Account" (with the nav's side gutter narrowed to 8px and no gap between tabs, in the design artifact) so four labels fit with room at 320 px. The screen title stays "My account".

## Decisions (user, 2026-11-28, second round)
- **U7 The Friends tab icon comes from the design artifact (Q1 option a).** The owner adds a "people" icon to the BottomNav component in the design artifact, with outline and filled states on the same 24 × 24 grid and 2px stroke. The refreshed snapshot is committed in PR 1, and PR 1 waits for it (as bottom-nav D5).
- **U8 Owner access to password testers' profiles is accepted for beta (was Assumption A7).** The owner can see password testers' friend and group profiles, as with My Plans D6. Testers are told in person, and it's on the before-leaving-beta legal review list.

## Design: how a plan for friends reaches a session without session code reading the sign-in
This is the PR 2 design for planning. It's described here because it decides which rules change; the plan may refine the mechanics.

1. `/account/profiles` is an account page. It renders the holder's profiles (names and interests) from the server, as My interests does.
2. Plan for friends switches the screen into a selection mode, all in that page's React state. Confirming builds a list of 1 to 5 **interest sets**: arrays of chip ids, copied from the selected profiles as rendered. No name or profile id goes into this list.
3. The screen then mounts the existing setup flow (`src/app/setup`) in a friends mode: group size fixed at 1, no "Who's coming?" step, and the interest sets passed in as a prop with a neutral name (a "mix-in" list, not "profiles" or "friends").
4. The Where step posts to the existing `createSession` Server Action in `src/app/actions.ts`, as it does on `/`. The post carries the setup answers plus the interest sets as form fields. The sets travel only in the POST body, never in a URL.
5. `createSession` validates the sets with the other answers: only with group size 1, at most 5 sets, each set 1 to 6 distinct places chip ids. It stores them unnamed with the new session, sets the creator's `p_<sessionId>` cookie (path `/s/<code>`) in its own response, and redirects to `/s/<code>`, a page. This is exactly what it does today.

Why this stays inside the rules:
- **Session code never reads the sign-in or imports account code.** `createSession` and the setup receive only chip ids. They don't know where the sets came from, and they import nothing from `src/lib/auth` or the profile modules. The scans must still pass, unchanged.
- **The account area never sees a seat's token.** The token is made and set inside `createSession`. The account page only hosts the form; no account code reads the action's response, and the participant cookie (path `/s/<code>`) is never sent to `/account/...`.
- **Sign-in cookies go only to the account area.** The action's POST goes to the page's own URL, `/account/profiles`, so the browser sends the `acct*` cookies there, as for every account form. The proxy refreshes tokens on that request as it does for any POST to a matched account path. `createSession` ignores them.
- **Never redirect from a Server Action to a cookie-setting Route Handler.** Not triggered: `createSession` sets its cookie itself and redirects to a page, as it does from `/` today.
- **No secret to protect, so no hand-off.** The sets are chip ids the holder could equally have tapped as their own picks. A hand-crafted post with sets from anywhere, signed in or not, only changes what that creator's own solo deck draws from. So nothing is verified, nothing is stored outside the session, and there's no rate limit beyond the create path's existing behaviour (Assumption A5).

Rules this needs recorded (not weakened):
- **New direction: an account page imports the setup flow and `createSession`.** Account → session imports aren't banned today. The separation tests should record this as allowed for `/account/profiles` only, and add a scan that the friends page passes the setup only chip ids, never a name or profile id.
- **CLAUDE.md "The setup UI is `src/app/setup`, mounted on the landing page, the dead ends and results":** add Friends & groups.
- **Bottom nav** (U5): the amendments listed under R1.
- **Accounts R2** ("Creating … a session must never require, offer or prompt for an account"): **no amendment needed.**
  - Creating a session from `/`, the dead ends and Swipe again is unchanged and needs no account.
  - Session screens still never offer or mention an account (the R20 line says "saved friends and groups", not "account").
  - Plan for friends is an account feature that offers a session, not a session that offers an account.

  For clarity, record a one-line note on R2: "A solo session can also be started from Friends & groups; the session itself is the same as any other."
- **Accounts R3** (no session record references an account) holds: the stored sets carry no account, profile or name.

## Problem & users
- **Account holder:** plans the same outings with the same people again and again. Today, the only way to get a friend's taste into a plan is to send them a link and wait for them to join and pick. Some friends won't open a link (a partner who "doesn't do apps", a parent, a group chat that ignores links), and the planner just wants good options that suit everyone.
- **Creator (signed in):** wants to plan on their own now, for people they know, without waiting for anyone.
- **Creator (signed out), guest, visitor:** not users of this feature. Their flows must not change.
- **The friends named in profiles:** not users, and never told. They're the people whose data this holds, so they get the strictest handling.

## Scope
**In scope**
- PR 1:
  - one account screen, "Friends & groups" at `/account/profiles`, to create, edit, delete and list friend profiles and group profiles. Each has a name and 1 to 6 interests from the 6 places chips (the same tap-to-pick UI as My interests);
  - a fourth bottom-nav tab, "Friends", for it.
- PR 2:
  - "Plan for friends" on that screen: select 1 to 5 profiles, then the setup (occasion, when, which day, where) runs on that screen;
  - a solo session whose deck or pool includes the selected interests;
  - one count-only line on its picks screen.

**Out of scope** (this feature)
- Any change to "Who's coming?" or the setup on `/`, the dead ends or Swipe again.
- Using profiles in sessions of 2 to 6 people, or mixing invited guests with profiles.
- Free text, notes, photos, contact details, birthdays, relationship labels or anything beyond a name and interests on a profile.
- Group profiles that list member profiles, or a group size on a group profile.
- Sharing a profile with, or sending it to, the friend; any invite through a profile; notifications.
- Using My interests automatically in a session (My interests stays never used in a session).
- Pre-selecting profiles when "Swipe again" opens the setup.
- Showing profile names anywhere in a session, in My Plans or in a snapshot.
- Guests using profiles.

**Later**
- Profiles in invite sessions ("Sam can't make the link, add Sam's taste").
- Using My interests as the creator's own default picks in Plan for friends.
- Group profiles made of friend profiles.
- Free-text preferences on a profile (would need its own OpenAI and Google exceptions).

## User stories
- As an account holder, I want to save my friends' interests once so that I don't have to ask them every time.
- As an account holder, I want to save "the climbing crew" with what that group likes so that I can plan for them as a whole.
- As a signed-in planner, I want to plan now for people I've saved, without sending a link, so that I get options that suit all of us.
- As a friend named in someone's profile, I want my name to stay in my friend's account and go nowhere else.
- As anyone using `/`, I want today's setup to work exactly as before.

## Requirements

### PR 1: Friends & groups and the Friends tab (never used in a session)

**Where it lives**
- **R1** The system must show Friends & groups as one screen at `/account/profiles`, inside the account area. The bottom nav has a fourth tab, "Friends" (proposed copy), which opens `/account/profiles` and is marked current there.
  - The tab order is "Plans", "Friends", "Interests", "Account" (Assumption A1). The My interests and My account tabs' labels are shortened to "Interests" and "Account" so four labels fit at 320 px (U9, U10); the screens keep their "My interests" and "My account" titles.
  - The tab follows every bottom-nav rule that isn't amended here: static and the same for everyone (R6, R7), never prefetched (R8), hidden during setup (R9, extended by R17), safe-area aware (R11), tap size, keyboard and landmark (R12), tokens and the BottomNav snapshot (R14), no analytics change (R15), no query string, fragment or identifier in its link (R16).
  - Bottom-nav amendments:
    - R1: four tabs in the order above, with the My interests and My account tabs labelled "Interests" and "Account";
    - R2: the nav also shows on `/account/profiles` in every state;
    - R4 and R16: the new target `/account/profiles`;
    - R5: Friends is current on `/account/profiles`;
    - R13: all four labels fit on one line at a 320 px viewport.
  - The new tab's icon is the "people" icon from the refreshed BottomNav snapshot (U7). PR 1 doesn't merge before that snapshot is committed.
- **R2** Creating, editing and deleting all happen on this one screen. No profile id, name or interest may appear in any URL, query string, fragment or page title. The page title is "Friends & groups · Swipe it out".
- **R3** A signed-out person opening the screen must see the existing account sign-in screen, with the nav and Friends current. Nothing about saved profiles is shown before sign-in, not even whether any exist. A sign-in started from this screen must end on it (as My Plans does).
- **R4** The screen must behave like My interests when the account check can't reach Supabase (the couldn't-check view), when accounts are unavailable (Preview), and when loading fails (a load-failed view with no partial list), with the nav in each state.

**Profiles**
- **R5** A holder can create a **friend profile** with a name and 1 to 6 interests, and a **group profile** with a name and 1 to 6 interests. The interests are exactly the 6 places chips that My interests uses (Eat, Drinks, Coffee, Games, Parks, Museums), shown with the same tap-to-pick tiles.
- **R6** A name must be 1 to 30 characters after trimming surrounding spaces and collapsing inner runs of spaces to one. It must be refused, with nothing saved, when it:
  - contains a control character, `<` or `>`;
  - contains `@`, `http`, `www.` (any case) or 7 or more consecutive digits (contact-like);
  - is the same as the name of another profile of the same kind in this account, ignoring case (Assumption A2).

  Letters of any script, digits, spaces, emoji and `' - . &` are allowed.
- **R7** A save with 0 interests, more than 6, a duplicate or an unknown interest must be refused, with nothing saved.
- **R8** A holder can have at most 20 friend profiles and at most 10 group profiles. Creating one beyond the limit must be refused with "You can save up to 20 friends." / "You can save up to 10 groups." (proposed copy), with nothing saved.
- **R9** A holder can edit a profile's name and interests. The same rules (R6, R7) apply; a refused edit leaves the stored profile unchanged.
- **R10** A holder can delete a profile after a confirmation ("Delete <name>? This can't be undone." with "Delete" (danger variant) and "Cancel"; proposed copy). Deletion is immediate and permanent.
- **R11** The screen must list the holder's friend profiles and group profiles in two sections, "Friends" and "Groups", each in alphabetical order of name (case-insensitive), each row showing the name and the interests' labels. An empty section shows a one-line prompt ("No friends saved yet." / "No groups saved yet."; proposed copy) and its add button.
- **R12** A holder must only ever see, edit or delete their own profiles. Any request naming another account's profile must change nothing and get the same response as a profile that doesn't exist.
- **R13** After each save or delete the screen must show a short notice ("Saved." / "Deleted." / "That didn't save. Try again."; proposed copy), announced to screen readers, like My interests.

**Privacy handling**
- **R14** Profile names and interests must never be:
  - logged (server logs, error messages, `logEvent` payloads), including Postgres errors that quote a row;
  - sent to OpenAI, Google Places or analytics;
  - written into any session, participant, pick, pool, swipe, My Plans or llm-call-log record.

  Only fixed event names are logged (`profiles_load_failed`, `profiles_save_failed`, `profiles_delete_failed`). PR 2's exception: unnamed interest sets, as set out in R18 to R21.
- **R15** Deleting the account must delete all of its profiles in the same operation (accounts R33).
- **R16** In PR 1, nothing about profiles may be read by, or change, any session screen, action or route, the landing page, the setup flow or My Plans.

### PR 2: Plan for friends (solo session with mixed-in interests)

**On Friends & groups**
- **R17** A signed-in holder with at least one profile must see a "Plan for friends" button (proposed copy) on Friends & groups. With no profiles, the button isn't shown, and the empty prompts remain (Assumption A3). The flow on this screen:
  - Tapping the button switches the list into selection mode. The heading "Who are you planning for?" shows, and rows become selectable (same order as R11).
  - The creator selects 1 to 5 profiles, friends and groups mixed, a group counting as one (Assumption A4).
  - "Next" (proposed copy) is disabled with 0 selected. A sixth row can't be selected, and "Up to 5 at a time." shows (proposed copy).
  - "Cancel" leaves selection mode with nothing changed.
  - While selection mode or the setup is open, the bottom nav is hidden (bottom-nav R9 extended to this screen) and Edit, Delete and Add aren't available.
- **R18** "Next" must fix the selected profiles' interests as shown at that moment (later edits or deletes don't change this plan), then open the setup on the same screen:
  - the steps are occasion, When?, Which day? and Where, with the same rules, lists, validation and errors as on `/`;
  - there's no "Who's coming?" step, and the plan is 1 person;
  - the step indicator counts 4 steps;
  - Back from the occasion step returns to selection mode with the selection kept.

  The setup stores nothing in a URL, history, storage or title, as on `/`. Leaving the screen (any tab, browser back) and coming back shows the list with selection and setup closed (as the landing page resets).
- **R19** Submitting Where must create the session through the same create path as `/`. The only extra input is the list of interest sets: chip ids only, with no name, profile id or account reference. Creating the session must still never read the sign-in.
  - The create path accepts sets only with group size 1, at most 5 sets, each 1 to 6 distinct places chip ids.
  - Anything else is refused before any Google call with the generic create failure ("Something went wrong. Try again?"), with the other answers kept.
  - Area errors show on Where exactly as on `/`.
  - On success the browser is on the new session's picks screen.

**The session**
- **R20** A session created this way must be an ordinary solo session (group size 1, full from the start, no share screen, no join, no live match), with the sets attached as up to 5 unnamed extra interest sets. Its picks screen must show "We'll mix in the interests of 2 saved friends and groups." (proposed copy; the number is the count of sets, "1 saved friend or group" for one). Nothing else on any session screen reflects the sets, and no name or interest of theirs is shown.
- **R21** The extra interest sets must count as if each were another person's picks, chips only (no free text, no query):
  - **Places session with a resolved area:** the place searches and the pool are planned and ranked from the creator plus each set as a separate person (up to 6 people in total). The OpenAI ranking call receives each set only as chip labels under "person 1" to "person N", in the existing shuffled order. The usual limits apply (at most 3 Text Searches, an 8-card pool, fallback to curated on failure).
  - **Curated session, or a places session that falls back:** the creator's deck is chosen from the union of the creator's picked categories and every set's categories (places chips mapped to catalogue categories as today). The creator's free text still matches only the creator's own picks (Assumption A6).
- **R22** The extra interest sets must be erased in the same write that builds the creator's deck or decides the pool (built or fallback), and otherwise deleted with the session. They're never sent to a browser after create, logged, or copied into My Plans snapshots. The picks line (R20) is shown only until the creator submits picks.
- **R23** A solo session's results, planner, plan swap, Save to My Plans and Swipe again behave as for any solo session. Swipe again opens the setup (on the results screen, as today) pre-filled with "Just me" and no interest sets.
- **R24** Every other path is unchanged:
  - the setup on `/`, the dead ends and Swipe again, all five setup steps;
  - sessions of 2 to 6 people;
  - guests, visitors and join.

  For sessions without sets, the create input, the per-person OpenAI request and the Google search requests are byte-identical to today's.
- **R25** Only fixed event names are logged for PR 2. A create failure logs only today's `session_create_failed`, and an invalid set list logs nothing, like other invalid setup answers.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Profile name (friend or group; may be a real third-party name) | Holder types it (PR 1) | The holder only, on Friends & groups. The owner can see password testers' profiles (U8). | Until the holder deletes the profile or the account. Never automatic. |
| Profile interests (1 to 6 chip ids) | Holder taps them | The holder only | Same as the name |
| Profile kind (friend / group), created and updated times | System | Holder (kind only) | Same as the name |
| Interest sets in the create post (chip ids only, ≤ 5) | Friends & groups page state, posted with Where (PR 2) | Our server only. They're in the holder's browser memory until create. | Not kept apart from the session row below |
| Extra interest sets attached to a session (unnamed, unattributed chip ids, ≤ 5) | Create | Nobody directly. The creator sees only the count line (R20) and the resulting cards. | Erased when the deck is built or the pool is decided; otherwise deleted with the session (≤ 7 days plus up to a day) |
| Chip labels of each set, as "person k" | Pool build | OpenAI (ranking call), in memory only | Not stored by us; OpenAI retention per the preferences exception |
| Chip kinds as Google Text Search types | Pool build | Google Places | Not stored by us; Google retention per the real-places exception |

## Privacy & safety review
1. **No personal data.** **Conflict, needs a new exception** (U2). Profile names are personal data about third parties who didn't consent. Proposed text for CLAUDE.md principle 1:
   > Exception (group-profiles): a signed-in account holder can save friend and group profiles on the Friends tab (`/account/profiles`). Each profile is a name (1 to 30 chars, no contact-like content) and 1 to 6 places chip ids. It's stored only in an account-owned table referencing the auth user ID (on delete cascade), with no other column about the person.
   >
   > Names may be real names of people who haven't consented. They're shown only to the holder, on that screen. They're never sent to OpenAI, Google Places or analytics, never logged, never put in a URL or title, and never stored with a session, My Plans or llm-call-log.
   >
   > "Plan for friends" runs the setup on that screen and posts only the chosen profiles' interest ids (≤ 5 sets, no names, no profile or account reference) to the normal create path. They're kept unnamed with the solo session until its deck or pool is decided.
   >
   > Owner access to password testers' profiles is accepted for beta (testers told in person, on the legal review list).

   The real-places exception's "labelled person 1 to person N, up to 6" also needs a clause saying a solo session's extra persons are saved interest sets (chip labels only, no text or query).
2. **Nobody sees anyone else's individual swipes.** Complies. The session has one participant; profiles never swipe. Solo result rules (own likes) apply.
3. **Results only after everyone finishes.** Complies. Solo: results when the creator finishes. No live match, no counts.
4. **Unguessable links; exactly the chosen number of people.** Complies. Group size is 1 and the session is full from the start, so anyone else with the link sees only the full screen. Profiles aren't participants and take no seats.
5. **Short retention.** **New known exception needed**: profiles are account-owned and kept until the holder deletes them or the account, beyond 7 days, like My interests and My Plans. On the session side, the unnamed sets are erased before the session ends. There's no hand-off record.
6. **Server-only data access.** Complies. The new table gets RLS with no policies and pgTAP tests. The browser talks only to our server: the account page and the existing create action. Session code still never reads the sign-in. The new allowed import (account page → setup and `createSession`) is recorded in the separation tests (see *Design*).
7. **Analytics cookieless and URL-masked.** Complies. `/account/profiles` has no query or fragment, the setup changes no URL, and no custom events are added. Names exist only in the DOM, which analytics doesn't send.

**Accounts R2, R3 and My interests:**
- Accounts R2 needs no amendment, only the clarifying note in *Design*.
- R3 holds.
- My interests stays never used in a session. Profiles reuse its chip list and UI, but are separate data.

**Before-leaving-beta legal review list (additions):**
- Real names of third parties stored without their consent, and whether a profile is data about the friend (access or erasure requests from the friend, not only the holder).
- Owner access to password testers' friend and group profiles.
- Sending a third party's interests (unnamed) to OpenAI and, as search types, to Google.

Abuse scenarios considered:
- **Stalking / profiling a person:** a holder could save "Ex – Drinks, Parks". It holds only 6 coarse chips, shows nothing to anyone else, and contains no location, schedule or contact. Contact-like names are refused (R6). Accepted.
- **Using a session to identify someone:** a session carries no names and no profile or account reference (R19, R20). Anyone else with the link sees only the full screen. Saving the plan to My Plans stores nothing about the sets (R22).
- **Sharing someone's data without consent:** profiles can't be shared, exported or sent (out of scope). The friend's data never leaves the holder's account except as unnamed chip ids, sent to OpenAI and Google.
- **Forged create posts:** a post with sets from anywhere only shapes that poster's own solo deck. It can't create more than one seat, add people or reach anyone else's session (R19, Assumption A5).
- **Enumerating other accounts' profiles:** responses for another account's profile equal "not found" (R12).
- **Name injection (markup, links, phone numbers):** refused by R6. Names render as text only.
- **Retaliation after a rejection:** not applicable. Nobody else is in the session.
- **Shared device:** profiles show only on the account screen while signed in, the same as the account page. The setup state resets when the screen is left (R18). Accepted.

## Acceptance tests

### PR 1
- **AT1** (R1, R2, R5, R11) Given a signed-in holder with no profiles, When they tap the "Friends" tab, Then `/account/profiles` shows both sections with their empty prompts, the nav shows Plans, Friends, Interests, Account with Friends current (`aria-current="page"`), and the title is "Friends & groups · Swipe it out".
- **AT2** (R1) Given `/`, `/account`, `/account/interests` and `/account/plans`, When each loads, Then the nav has the four tabs in order, each current tab is as before, and Friends' link is exactly `/account/profiles`, not prefetched. And no `/s/...` view shows the nav.
- **AT3** (R1) Given a 320 px viewport, When any nav screen loads, Then all four labels show on one line without truncation, and each tab is at least 48 × 48 px. And at 200% text zoom, labels stay readable and unclipped (manual check).
- **AT4** (R5, R11, R13) Given that holder, When they add friend "Sam" with Eat and Games, and group "Climbing crew" with Parks, Then "Saved." is announced, "Sam · Eat, Games" appears under Friends and "Climbing crew · Parks" under Groups, and both are still there after a reload.
- **AT5** (R11) Given friends "zoe", "Alex" and "mia", When the screen loads, Then they're listed Alex, mia, zoe.
- **AT6** (R6) Given the add form, When the name is "  Sam   Lee  ", Then it's saved as "Sam Lee". And a 30-character name saves, while a 31-character name, an empty name and a name of only spaces are refused, with nothing saved.
- **AT7** (R6) Given the add form, When the name is `sam@x.io`, `www.sam`, `HTTP sam`, `Sam 0712345` (7 digits), `<b>Sam</b>` or contains a tab character, Then each is refused, with nothing saved. And `Sam 071234` (6 digits), `Zoë`, `李雷`, `Sam & Jo` and `Mia 🎳` save.
- **AT8** (R6) Given friend "Sam" exists, When the holder adds friend "sam", Then it's refused. And adding group "Sam" succeeds.
- **AT9** (R7) Given the add form, When it's posted with 0 interests, 7 interests, a duplicate interest or an unknown id (for example `bowling`), Then each is refused, with nothing saved.
- **AT10** (R8) Given 20 friend profiles, When the holder adds a 21st, Then "You can save up to 20 friends." shows and the count stays 20. Given 9 group profiles, When a 10th is added, Then it saves, and an 11th is refused.
- **AT11** (R9) Given friend "Sam" with Eat, When the holder renames it to "Sammy" and adds Coffee, Then the row reads "Sammy · Eat, Coffee". And an edit to an invalid name leaves "Sammy · Eat, Coffee" stored.
- **AT12** (R10) Given friend "Sam", When the holder taps Delete, Then "Delete Sam? This can't be undone." shows. Cancel keeps it. Delete removes it, "Deleted." shows, and a reload doesn't bring it back.
- **AT13** (R3) Given a signed-out browser, When it opens `/account/profiles`, Then the sign-in screen shows with the nav (Friends current) and no profile, count or hint. And after a password sign-in from there, Then the browser is on `/account/profiles`.
- **AT14** (R12) Given holders A and B, When A posts an edit or delete naming B's profile id, Then B's profile is unchanged and A gets the same response as for a random id.
- **AT15** (R4) Given the proxy's check is `unreachable`, When the screen loads, Then the couldn't-check view shows with the nav and no profile is read. Given accounts unavailable (Preview), Then the unavailable view shows. Given a database read failure, Then the load-failed view shows, with no partial list, and only `profiles_load_failed` is logged.
- **AT16** (R1, R2) Given the proxy config, When it's read, Then its matcher lists `/account/profiles` by name alongside the existing entries, and nothing like `/account/:path*`.
- **AT17** (R2, R14) Given every add, edit, delete and failure path, When server logs, analytics payloads and the browser history are inspected, Then no name, interest or profile id appears in any of them. And a forced database error on save logs only `profiles_save_failed`, with no row content.
- **AT18** (R15) Given a holder with profiles, When they delete their account, Then their profiles are gone in the same operation, and another account's profiles are untouched.
- **AT19** (R14, R16) Given the source, When the separation scans run, Then session code, setup, the landing page, `src/lib/llm`, `src/lib/places` and My Plans code never reference profile modules or tables. And the profile table has no grants for `anon`/`authenticated` (pgTAP).

### PR 2
- **AT20** (R17) Given a signed-in holder with friends Sam and Alex and group Climbing crew, When they tap "Plan for friends", Then "Who are you planning for?" shows with selectable rows, the nav is hidden, and Edit, Delete and Add aren't available. And with no profiles, "Plan for friends" isn't shown.
- **AT21** (R17) Given 6 profiles in selection mode, When 5 are selected, Then the sixth can't be selected and "Up to 5 at a time." shows. With 0 selected, "Next" is disabled. And Cancel returns to the list with the nav shown.
- **AT22** (R18) Given Sam and Climbing crew selected, When the holder taps Next, Then the occasion step shows "1 of 4", and the steps run occasion → When? → Which day? → Where with no "Who's coming?". Back from the occasion step returns to the selection with both still selected. And no URL, history entry or title changes during the flow.
- **AT23** (R18) Given the setup open at When?, When the holder taps away (browser back or another page) and returns to Friends, Then the list shows with selection and setup closed, and the nav shown.
- **AT24** (R19, R20, R21) Given that flow with a resolved area, When the holder submits Where, Then the browser is on a solo session's picks screen showing "We'll mix in the interests of 2 saved friends and groups.". And once they submit picks, the pool build plans searches from 3 people (creator, Sam's chips, the crew's chips), with no free text or query for the two sets.
- **AT25** (R19) Given a captured create post from Friends & groups, When it's inspected, Then it holds the setup answers and the chip-id sets only: no name, no profile id, no account id. And the request URL is `/account/profiles` with no query.
- **AT26** (R21) Given AT24's session, When the OpenAI ranking request and the Google requests are captured, Then the ranking lists person 1 to person 3 with chip labels only. Neither "Sam" nor "Climbing crew" appears in any request.
- **AT27** (R21) Given a solo session with one set (Museums) and no Google key, When the creator's stored picks include Eat and no culture chip, Then their curated deck is chosen from the food-drink and culture categories.
- **AT28** (R22) Given AT24's session, When the pool is decided (built or fallback), Then the extra sets are gone in that same write, and the picks line no longer shows. And for a curated session, they're gone once the creator's deck is built.
- **AT29** (R23) Given a session with sets, When the creator finishes, saves to My Plans and taps Swipe again, Then results show their own likes as in any solo session, the snapshot holds no set data, and the setup opens with "Just me" and no sets.
- **AT30** (R18) Given the holder selected Sam (Eat) and tapped Next, When Sam is edited to Parks or deleted (in another tab) before Where is submitted, Then the session still gets Eat.
- **AT31** (R19) Given a create post with sets and group size 2, or 6 sets, or a set with 0 or 7 chips, a duplicate chip or an unknown id, When it's submitted, Then no session is created, no Google call is made, nothing is logged, and "Something went wrong. Try again?" shows with the other answers kept.
- **AT32** (R19, R20) Given a create post with one valid set sent from `/` by a signed-out browser (hand-crafted), When it's submitted, Then a solo session with that set is created and nothing else is affected (accepted, Assumption A5).
- **AT33** (R19, R22) Given the source, When the separation scans run, Then `src/app/actions.ts`, `src/app/setup`, session code, `src/lib/places` and `src/lib/llm` still never read the sign-in or name profile modules or tables. The Friends page passes the setup only chip-id sets, and no account code reads a participant token or the create action's response.
- **AT34** (R20) Given AT24's session link opened in another browser, When it loads, Then it shows the full screen with only the occasion, as any full solo session.
- **AT35** (R24) Given sessions created from `/` (1, 2 and 4 people), When their create input, per-person OpenAI request and Google requests are captured, Then they're byte-identical to today's fixtures. And "Who's coming?" on `/` is unchanged.
- **AT36** (R25, R14) Given create failure paths with sets, When logs are inspected, Then only `session_create_failed` appears (or nothing, for invalid sets), with no name, interest or set content.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1 | AT1, AT2, AT3, AT16 |
| R2 | AT1, AT16, AT17 |
| R3 | AT13 |
| R4 | AT15 |
| R5 | AT1, AT4 |
| R6 | AT6, AT7, AT8 |
| R7 | AT9 |
| R8 | AT10 |
| R9 | AT11 |
| R10 | AT12 |
| R11 | AT1, AT4, AT5 |
| R12 | AT14 |
| R13 | AT4 |
| R14 | AT17, AT19, AT36 |
| R15 | AT18 |
| R16 | AT19 |
| R17 | AT20, AT21 |
| R18 | AT22, AT23, AT30 |
| R19 | AT24, AT25, AT31, AT32, AT33 |
| R20 | AT24, AT32, AT34 |
| R21 | AT24, AT26, AT27 |
| R22 | AT28, AT33 |
| R23 | AT29 |
| R24 | AT35 |
| R25 | AT36 |

## Proposed copy
- Bottom-nav tab: "Friends"
- Screen title: "Friends & groups"; sections "Friends", "Groups"; buttons "Add a friend", "Add a group", "Edit", "Delete", "Save", "Cancel"
- Name field label: "Name"; hint: "A first name or nickname is enough." (nudges toward less data)
- Empty: "No friends saved yet." / "No groups saved yet."
- Limits: "You can save up to 20 friends." / "You can save up to 10 groups."
- Name errors: "Use 1 to 30 letters. No emails, links or phone numbers." / "You already have a friend called that." / "You already have a group called that."
- Interests error: "Pick at least one."
- Delete confirm: "Delete <name>? This can't be undone." with "Delete" / "Cancel"
- Notices: "Saved." / "Deleted." / "That didn't save. Try again."
- Plan button: "Plan for friends"; selection heading "Who are you planning for?"; "Next", "Cancel"; "Up to 5 at a time."
- Picks line: "We'll mix in the interests of 2 saved friends and groups." / "We'll mix in the interests of 1 saved friend or group."

## Assumptions
- **A1:** Tab order is Plans, Friends, Interests, Account: the people you plan with sit next to Plans, and My account stays last.
- **A2:** Names are unique per kind per account, ignoring case, so rows and the selection are never ambiguous.
- **A3:** With no profiles, "Plan for friends" is hidden rather than disabled; the empty prompts already point to adding one. (The old signed-out case is moot: the screen is signed-in only.)
- **A4:** At most 5 profiles per plan, so the creator plus the sets is at most 6 people, matching the group cap that search planning, fairness and person labels already handle. A group profile counts as one person.
- **A5:** The create path doesn't check where the sets came from. They're non-secret chip ids that only shape the poster's own solo deck, so there's no hand-off code, no lifetime and no new rate limit. (The old 30-minute hand-off is gone.)
- **A6:** In curated decks, a set's categories widen the creator's single deck (union). Free-text matches stay the creator's own. Solo has only one deck, so per-person decks don't apply.
- **A8:** Swipe again after a Plan for friends session opens the results screen's setup as "Just me" with no sets, because results can't read the account. To plan with friends again, the holder starts from the Friends tab.
- **A9:** The four-step setup reuses the existing step screens. Only the who step is left out, and the indicator counts 4.

## Open questions
None.

## History
- 2026-11-28 draft written (issue #20; user decisions U1 to U3 given with the request)
- 2026-11-28 revised after the user's answers (U4 to U6):
  - Plan for friends starts on Friends & groups, with the setup there; the "Skip the invite" tile, the hand-off code and its rate limit are removed;
  - a fourth "Friends" tab;
  - a count-only picks line;
  - accounts R2 needs no amendment (clarifying note only);
  - old A3 and A5 replaced.
- 2026-11-28 recorded U7 (Friends icon from the design artifact, PR 1 waits for the snapshot) and U8 (owner access to testers' profiles accepted for beta; old A7). No open questions remain.
- 2026-11-28 recorded U9 (tab label "Interests") and reworded AT27 (the picks form needs at least 3 chips).
- 2026-11-28 recorded U10 (tab label "Account"; nav gutter 8px, no gap).
