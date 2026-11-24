# My interests: tap-to-pick interest profile

Status: approved <!-- draft → approved (user only) → building → shipped -->
Slug: my-interests
Build order: 2 of 10 (GitHub issue #14)
Depends on: accounts (shipped: identity, account area, deletion R30/R33, D8, D18), preferences and real-places (the picks screen tiles and the places chip set in `src/lib/core/places.ts`), design-system (existing `PickTile`, buttons). Context only, not specced here: #15 planner, #17 bottom nav, #20 group step, #21 shared-link profiles.

## Summary
A signed-in account holder can keep a short, tap-to-pick list of what they enjoy (for example Eat, Coffee, Games), saved in their account and editable at any time. It uses the same tiles as the picks screen and has no typing. In this slice the profile is only stored, shown to its holder, and deleted with the account: **it is not used in any session yet** (D1), so "an account is never linked to a session" stays true. The planner (#15) is the first intended consumer. #17, #20 and #21 reuse the same tap-to-pick screen later.

The key tension: a persistent profile needs an identity that outlives a 7-day session, and the only one we have is the account. Using the profile inside a session (for example pre-filling picks) would bring account data into a session, which CLAUDE.md and accounts R3 forbid today. The user chose to keep that out for now (D1); no principle changes.

## Problem & users
- **Account holder:** wants to say once what they generally like, so later plans (quick, general plans in #15) can start from it rather than from scratch every time. Today the only preferences are the per-session picks, which die with the session after 7 days.
- **Visitor / signed-out person:** has no profile. Opening My interests signed out shows the existing signed-out account area.
- **Creator / Guest:** unchanged. Sessions behave exactly as today, signed in or not.
- **Owner:** can read every table in the Supabase dashboard, and knows every password-account tester's password (accounts D18), so can sign in as them and see or change their interests.

## Scope
**In scope**
- A "My interests" screen in the account area, reached from the signed-in account page by a "My interests" button.
- Tap-to-pick tiles for a fixed v1 list of interests (D2), with Save.
- Storing at most one interests profile per account, tied only to the account's auth user ID.
- Clearing it (save with nothing selected) and removing it with account deletion (accounts R30, R33).
- CLAUDE.md updates (principle 1 accounts exception, out-of-scope line), in the build PR.

**Out of scope** (this feature)
- Any use of the profile in a session: pre-filling picks, choosing cards, ranking, the setup flow (D1).
- Free text of any kind in the profile.
- Sending the profile to OpenAI, Google Places, analytics or anyone else.
- Showing a profile to anyone other than its holder: no friend, group or shared-link profiles (#20, #21).
- The bottom navigation (#17), the planner (#15), My Plans (#18).
- Data export (D4).
- Mapping new interest options to new activity types (the issue leaves this for later).
- Any change to the landing page (accounts R1 stays: it looks the same signed in or out).

**Later**
- #15 planner reads the profile for quick, general plans (needs its own decision on account-to-plan linking).
- #17 moves My interests into a bottom-nav tab.
- #20 friend and group profiles and #21 interests given through a shared link reuse the same tap-to-pick screen.
- A broader interest list and its mapping to activity types.
- Pre-filling the picks screen from the profile, if a later spec justifies it (D1).

## User stories
- As an account holder, I want to tap the things I enjoy and save them, so the app knows my general taste next time.
- As an account holder, I want to change or clear my interests whenever I like.
- As an account holder, I want my interests gone when I delete my account.
- As a guest, I want sessions to work the same whether or not I have an account or a profile.

## Requirements

**Access**
- **R1** A signed-in account holder can open My interests from the signed-in account page through a "My interests" button. Until #17, this is the only entry point (D5).
- **R2** A signed-out person, or one whose sign-in is invalid, expired or revoked, opening My interests sees the existing signed-out account view and no interests. On a Vercel preview build they see the existing "Sign-in isn't available on preview builds." view (accounts R40).
- **R3** Every load of My interests and every save must confirm the sign-in with Supabase Auth on the server (as accounts R24). A save from a browser whose sign-in has ended (signed out elsewhere, all devices signed out, account deleted) stores nothing and shows the signed-out view.
- **R4** A person can read and change only their own interests. The account is taken only from the confirmed sign-in, never from anything the browser sends.
- **R5** If Supabase Auth can't be reached on load, My interests shows the existing "Couldn't load your account right now. Please try again." view with a retry, and no sign-in cookies are cleared (as accounts R43).

**Picking and saving**
- **R6** My interests shows the v1 interest list as tap-to-pick tiles that look and behave like the picks-screen tiles: one tap toggles a tile, keyboard toggling works, and each tile tells screen readers whether it is selected. There is no text input on the screen.
- **R7** The v1 list is exactly the 6 places chips, with the same labels and emoji as the picks screen: Eat, Drinks, Coffee, Games, Parks, Museums (D2).
- **R8** On open, the tiles show the holder's saved interests selected, or none selected if nothing is saved.
- **R9** The holder can select 0 to 6 interests. Tapping "Save" stores exactly the selected set, replacing any earlier one, and shows "Saved." (proposed copy). There is no minimum (Assumption A4).
- **R10** Saving with nothing selected removes the stored profile entirely (no empty record kept) and shows "Interests cleared." (proposed copy).
- **R11** The server must reject a save with more than 6 interests, a duplicate, or any value not in the current list, storing nothing and changing nothing. The screen shows "Couldn't save. Please try again." (proposed copy).
- **R12** If a save fails for any other reason (database or Supabase Auth unreachable), nothing changes, the selection stays on screen, and the screen shows "Couldn't save. Please try again." The screen never shows "Saved." unless the save was stored.
- **R13** A double tap on Save, or two quick saves, stores one final state equal to the last selection; the screen never ends up showing a selection different from what is stored. When the same account saves from two devices, the last save wins.
- **R14** If an option is retired from the list later, a stored value that is no longer in the list is not shown and is dropped on the holder's next save.
- **R15** My interests is never cached by the browser, a CDN or the server (as accounts R27). After sign-out, pressing Back doesn't show the interests.

**Separation from sessions**
- **R16** No session screen, action, route or record reads, shows, stores or references a holder's interests, and the picks screen is never pre-filled from them. Sessions behave identically whether or not the person has an account or saved interests (accounts R2, R3 unchanged).
- **R17** Sign-in cookies still reach only the account area; My interests lives inside it (accounts R3, A2).

**Data handling**
- **R18** The only data this feature stores is, per account, the set of selected interest identifiers, referenced only by the auth user ID. No email, name, free text, timestamps of use, device data or session reference is stored with it (Assumption A6).
- **R19** Interests are deleted, in the same operation, when the account is deleted (accounts R30, R33). A deletion that can't remove them leaves the account intact, as accounts R33 requires.
- **R20** Interests are never deleted automatically while the account exists (accounts D4); they are removed only by the holder clearing them (R10) or deleting the account (R19).
- **R21** Interests are read and written only by our server, behind RLS deny-all with no grants for `anon` or `authenticated` (accounts R35).
- **R22** Interests, auth user IDs and the selected set must never be logged, put in a URL, sent to analytics, included in error messages, or sent to OpenAI, Google Places or any other third party. Failures are logged only by fixed event names (proposed: `interests_load_failed`, `interests_save_failed`).

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| Selected interests (0–6 identifiers from the fixed list) with the auth user ID | The holder, by tapping and saving | The holder on My interests; the server; the owner in the Supabase dashboard; for password accounts, the owner also by signing in as the tester (D18) | Until the holder clears them (R10) or deletes the account (R19); never automatically (R20). Supabase backups may hold them for a while (accounts D9, pre-beta legal list) |
| Unsaved selection on screen | The holder | The holder's browser only | Gone when the page is left; never stored |

Not collected: free text, names, contacts, location, timestamps of use, any link to a session or participant.

## Privacy & safety review
1. **No personal data:** changes slightly. The interests are personal data tied to an account (and through it to an email). They are a fixed list of activity types (no free text, R6), so the holder can't type contact details or sensitive facts into them. The v1 list holds nothing that hints at health, religion, sexuality or politics; any later list change must keep that (D2). Covered by the accounts exception's "our own tables reference only the auth user ID"; proposed wording below names interests as account-owned data. Never sent to OpenAI, Google or analytics (R22).
2. **Nobody sees anyone else's individual swipes:** complies. Interests are never shown to anyone but the holder and never used in a session (R16).
3. **Results only after everyone finishes:** complies; no session change (R16).
4. **Unguessable links, fixed session size:** complies; no session change.
5. **Short retention:** covered by the existing accounts exception (kept until the holder deletes it, never automatically). Clearing (R10) removes the record, not just empties it.
6. **Server-only data access:** complies. Server-only reads and writes, RLS deny-all (R21); the browser holds no new cookies or keys and talks to no third party.
7. **Cookieless, URL-masked analytics:** complies. The My interests URL carries no identifiers or selections, and no custom events are added (R22).

**Accounts D18 (owner knows password-account testers' passwords):** the owner can sign in as any password-account tester and see or change their interests. Independently, the owner can read every table in the dashboard for every account, Google ones included. Accepted for beta with no in-app note (D3); it stays on the before-leaving-beta list.

**Accounts D8 (data export):** the screen shows everything stored about the holder's interests, and the account page shows email, name and created date, so the holder can see all of it. No download is added in this slice (D4). Whether the right of access or portability requires a download is added to the before-leaving-beta legal list; no conclusion here.

**Accounts A5 (deletion without a second sign-in):** still fine. The account now holds email, name and up to 6 low-sensitivity interests.

**Proposed CLAUDE.md changes** (build PR, after approval)
- Principle 1, accounts exception, after "never copy the email or name": "Account-owned data: My interests (my-interests spec), the holder's selected interest identifiers only, never used in a session."
- *Out of scope* line: add "My interests (my-interests spec)" to the allowed account features.
- *Current status*: one line for my-interests.

Abuse scenarios considered:
- **Shared or borrowed device / controlling partner:** someone on a signed-in browser could see or change the interests. Low sensitivity (6 activity types), no history, and the existing sign-out options apply.
- **Identifying or locating someone:** interests are never shown to anyone else, never linked to a session, and hold no location (R16, R18). Nobody in a session can learn whether someone has a profile.
- **Sharing someone's data without consent / profiling others:** not possible in this slice; there are no friend, group or shared-link profiles (#20, #21 must assess this when they add them).
- **Tampering:** a save naming another account, or with values outside the list, has no effect (R4, R11).
- **Stale sign-in:** a save after sign-out elsewhere or deletion stores nothing (R3).
- **Catfishing, harassment, retaliation after rejection:** no profile is visible to others and nothing is sent, so there is nothing to abuse.
- **Owner access:** see D18 above.

## Acceptance tests
**Happy path**
- **AT1** (R1, R6, R7, R8) Given a signed-in holder with nothing saved, When they tap "My interests" on the account page, Then they see 6 tiles (Eat, Drinks, Coffee, Games, Parks, Museums) with the picks-screen labels and emoji, none selected, and no text field.
- **AT2** (R9, R8) Given that screen, When they select Eat, Coffee and Games and tap Save, Then "Saved." shows; When they reload or open My interests on another browser signed in to the same account, Then exactly those 3 are selected.
- **AT3** (R9) Given saved Eat, Coffee, Games, When they deselect Games, select Parks and save, Then exactly Eat, Coffee, Parks are stored.
- **AT4** (R9) Given the screen, When they select exactly 1, and separately all 6, and save, Then each saves and reloads as selected.
- **AT5** (R10) Given saved interests, When they deselect all and save, Then "Interests cleared." shows, no interests record exists for the account, and reopening shows none selected.
- **AT6** (R6) Given the screen, When a tile is toggled with the keyboard (Tab, Space/Enter), Then it toggles and its selected state is announced (`aria-pressed`).

**Access control**
- **AT7** (R2) Given a signed-out visitor, When they open the My interests address directly, Then they see the signed-out account view and no interests.
- **AT8** (R2) Given a Vercel preview build, When anyone opens My interests, Then they see "Sign-in isn't available on preview builds." and no request goes to Supabase Auth.
- **AT9** (R3) Given a holder with My interests open on browser B, When they choose "Sign out on all devices" on browser A and then tap Save on B, Then nothing is stored and B shows the signed-out view.
- **AT10** (R3, R19) Given a holder with My interests open on browser B, When they delete the account on browser A and then tap Save on B, Then nothing is stored and no interests record exists for that user ID.
- **AT11** (R4) Given holders X and Y with different saved interests, When X sends a save whose payload includes Y's auth user ID (or any extra field), Then only X's interests change, and Y's are unchanged; X's screen never shows Y's interests.
- **AT12** (R5) Given a signed-in holder, When they open My interests while Supabase Auth is unreachable (simulated), Then they see "Couldn't load your account right now. Please try again." with a retry, cookies unchanged.

**Validation and limits**
- **AT13** (R11) Given a signed-in holder with saved Eat, When a save is posted with 7 values, a duplicate (Eat twice), an unknown value (`nightclubs`), a classic category id (`food-drink`), a non-list payload, or an over-long string, Then each is rejected, "Couldn't save. Please try again." shows, and Eat alone is still stored.
- **AT14** (R14) Given a stored profile containing a value later removed from the list (fixture), When the holder opens My interests, Then that value isn't shown; When they save, Then the stored set contains only listed values.
- **AT15** (R13) Given the screen, When Save is tapped twice quickly, and separately when two saves with different selections are sent in quick succession, Then exactly one record exists, it equals the last selection, and the screen shows that selection.
- **AT16** (R13) Given the same account on two browsers, When A saves Eat and then B saves Parks, Then Parks alone is stored, and A shows Parks after reload.

**Failure paths**
- **AT17** (R12) Given a selection, When Save fails because the database is unreachable (simulated), Then "Couldn't save. Please try again." shows, the selection stays on screen, "Saved." never shows, and the stored set is unchanged; When they retry after recovery, Then it saves.
- **AT18** (R15) Given My interests, When its response headers are inspected, Then it is private and not storable; and after signing out, pressing Back doesn't show the interests.

**Separation and data handling**
- **AT19** (R16, R17) Given a signed-in holder with saved interests, When they create a session, a guest joins, both pick, swipe and see results, Then the picks screen starts with no tile selected, no screen mentions interests or accounts, no session-side record contains the user ID or interests, and the browser sends no sign-in cookie to any session URL; a source test confirms no session code reads the interests.
- **AT20** (R16) Given two otherwise identical sessions, one created by a holder with saved interests and one by a signed-out person, When the per-person OpenAI and Google requests and every session response are compared, Then they don't differ because of the interests.
- **AT21** (R18) Given the schema, When the interests storage is inspected, Then it holds only the auth user ID and interest identifiers (no email, name, text, session reference or use timestamps), with at most one record per account.
- **AT22** (R19) Given a holder with saved interests, When they delete the account, Then the auth user and the interests record are gone in one operation; Given deletion fails (simulated), Then both remain and the holder stays signed in with the existing deletion-failure message.
- **AT23** (R20) Given an account with saved interests and no sign-in for 400 days, When the daily cleanup runs, Then the interests still exist.
- **AT24** (R21) Given the publishable key, When the interests storage is queried through Supabase's data API, Then access is denied; pgTAP confirms RLS is on with no grants for `anon`/`authenticated`.
- **AT25** (R22) Given successful and failed loads and saves, When server logs, error messages, URLs, analytics payloads and outbound requests to OpenAI and Google are inspected, Then none contains the interests or the auth user ID, and failures appear only as `interests_load_failed` / `interests_save_failed`.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1  | AT1 |
| R2  | AT7, AT8 |
| R3  | AT9, AT10 |
| R4  | AT11 |
| R5  | AT12 |
| R6  | AT1, AT6 |
| R7  | AT1 |
| R8  | AT1, AT2 |
| R9  | AT2, AT3, AT4 |
| R10 | AT5 |
| R11 | AT13 |
| R12 | AT17 |
| R13 | AT15, AT16 |
| R14 | AT14 |
| R15 | AT18 |
| R16 | AT19, AT20 |
| R17 | AT19 |
| R18 | AT21 |
| R19 | AT10, AT22 |
| R20 | AT23 |
| R21 | AT24 |
| R22 | AT25 |

## Proposed copy
- Account page button: "My interests".
- My interests title: "My interests". Subtitle: "Tap what you're into. We'll use it for quick plans later."
- Button: "Save". Confirmations: "Saved." / "Interests cleared."
- Error: "Couldn't save. Please try again."
- Link back: "Back to your account".

## Decisions (user, 2026-11-24)
- **D1** No session use yet. The profile is stored in the account only; it is never used in a session (no pre-fill, no card choice). Accounts R3 and "an account is never linked to a session" stay as they are; no principle changes.
- **D2** The v1 list is the 6 places chips (Eat, Drinks, Coffee, Games, Parks, Museums), stored by their existing stable identifiers, since they already map to place kinds and catalogue categories. Any later option must not hint at health, religion, sexuality or politics.
- **D3** The owner's ability to sign in as a password-account tester and see or change their interests (accounts D18), and the owner's dashboard access to every account's interests, are accepted for beta with no in-app note. Stays on the before-leaving-beta list.
- **D4** No data export. Whether the right of access or portability needs a download goes on the before-leaving-beta legal list.
- **D5** My interests is its own screen in the account area, opened from a "My interests" button on the signed-in account page, so #17 can later turn it into a tab. **Note for the plan:** `src/proxy.ts` matches exactly `/account`, and tokens refresh only there, never during a Server Component render. The sign-in cookies (path `/account`) already reach sub-paths, but a sub-path screen and its save must still confirm the sign-in (R3) and must not refresh tokens during render; the plan decides how (for example extending the matcher to the new path), keeping the `x-acct-check` pattern.

## Assumptions
- **A4:** No minimum number of interests (the picks screen's minimum of 3 is per session and doesn't apply). An explicit Save button, not autosave on each tap, so a stored state is always one the holder confirmed.
- **A6:** No "last updated" or other timestamp is stored or shown; nothing needs it in this slice.
- **A7:** No save rate limit of our own: each save overwrites one small record, and the sign-in check (R3) bounds who can save. Revisit if abuse appears.

## Open questions
None.

## History
- 2026-11-24 draft written (issue #14): account-only storage of 0–6 of the places chips, no session use; open questions 1–5.
- 2026-11-24 revised after the user's answers to questions 1–5 (D1–D5): no session use; the 6 places chips; owner access to tester interests accepted for beta with no in-app note (R23, AT26 and the note copy removed; "Only you see this" dropped from the subtitle); no data export, access/portability on the pre-beta legal list; own screen in the account area, proxy matcher noted for the plan. No open questions remain.
