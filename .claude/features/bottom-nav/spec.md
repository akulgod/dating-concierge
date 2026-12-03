# Bottom navigation: the app shell (Plans, My interests, My account)

Status: shipped <!-- draft → approved (user only) → building → shipped -->
Slug: bottom-nav
Build order: owner's build order 5 of 10 (GitHub issue #17)
Depends on: plan-setup (landing page with `SetupLauncher`), accounts (`/account`), My interests (`/account/interests`), design-system (tokens, components; **a design snapshot refresh is needed before building**: the snapshot has no tab bar or bottom nav component, so the owner adds a BottomNav component to the design artifact (D5)). Later: My Plans (owner's #6, GitHub issue #18) adds a second destination under Plans.

## Decisions (user, 2026-11-25)
- **D1** The nav shows only on `/`, `/account` and `/account/interests`, never on any session screen (`/s/[code]`, every view, including the dead ends and the Swipe again setup).
- **D2** The nav is hidden from "Start" until the setup flow is closed or the session is created.
- **D3** The nav is static, the same for everyone, with no signed-in indicator. It never reads the sign-in.
- **D4** "My interests" is shown to everyone and leads to `/account/interests`, which shows the existing sign-in screen when signed out.
- **D5** The owner adds a BottomNav component (and any token it needs) to the design artifact. The refreshed snapshot is committed in the build PR, and the nav is built only after it exists.
- **D6** Until My Plans exists, "Plans" opens today's landing page at `/`, unchanged.
- **D7** The landing page's separate "Account" link is removed; the "My account" tab replaces it. This amends accounts R1 and A1 (which require an "Account" link on the landing page); the accounts feature's static-landing check moves to the "My account" tab.

## Summary
A bottom navigation bar with three tabs, **Plans**, **My interests** and **My account**, shown on the landing page and the two account screens. It turns today's single landing page plus a small "Account" link into an app shell that later features (My Plans, account stats) slot into.

It is links only: no new data, no new routes, no env vars, no dependencies, no sign-in read. Plans opens today's create flow at `/`; My Plans is not built and not part of this spec. The nav never appears on session screens (`/s/[code]`, every view), so swiping, sharing and results stay exactly as they are and a session link reveals nothing about accounts.

## Problem & users
- **Creator-to-be (anyone on `/`):** today the landing page is one "Start" button and a small underlined "Account" link. There is no visible place for My interests, and as more account features land there is nowhere to put them.
- **Account holder:** to reach My interests they must open Account, sign in, then tap "My interests". Moving between the account page, My interests and creating a plan means "Back to start" / "Back to your account" links.
- **Guest / Visitor on a session link:** not a user of this feature. Their screens must not change (principle 4: before joining, a visitor sees only the occasion; accounts: session screens never mention accounts).

## Scope
**In scope**
- A bottom nav with three tabs on `/`, `/account` and `/account/interests`.
- Plans → `/` (the existing setup flow). My interests → `/account/interests`. My account → `/account`.
- The current tab is marked visually and for assistive technology.
- Removing the landing page's separate "Account" link (the My account tab replaces it).
- Building the nav from the BottomNav component of the refreshed design snapshot (D5).

**Out of scope** (this feature)
- My Plans (owner's #6) and any "Plans" sub-screen or sub-menu. The Plans tab has a single destination until My Plans lands.
- Any signed-in indicator, badge, avatar, name or count in the nav.
- The nav on any `/s/[code]` screen (join, picks, waiting, swipe, done, results, full, expired, not found, the Swipe again setup).
- New routes, new account screens (stats, settings), account features beyond what exists.
- Changing the account screens' content or the setup flow's steps.
- Linking accounts to sessions; reading interests in sessions.
- Top navigation, a hamburger menu, desktop sidebar.

**Later**
- My Plans (owner's #6) under Plans: the tab may then open a screen offering "Create new plan" and "My Plans", or keep `/` with a link to My Plans; decided in that spec.
- Account stats and other account screens (owner's #10, #11) reached from My account.
- Removing the now-redundant "Back to start" / "Back to your account" links on account screens, once the nav has been used for a while (Assumption A3).

## User stories
- As anyone on the landing page, I want to see the app's three areas at the bottom of the screen so that I can find My interests and my account without hunting for a small link.
- As an account holder, I want to switch between My interests, my account and creating a plan with one tap so that I don't chain "Back to …" links.
- As a guest opening a session link, I want the session screen to look exactly as it does today, with nothing about accounts, so that joining stays one tap and doesn't ask me to sign in.

## Requirements
- **R1** The system must show a bottom nav with exactly three tabs, in this order: "Plans", "My interests", "My account" (proposed copy), each with a visible text label.
- **R2** The bottom nav must appear on the landing page (`/`), the account page (`/account`) and the My interests screen (`/account/interests`), in every state those screens have (signed out, signed in, couldn't check, sign-in unavailable, load failed, deleted confirmation).
- **R3** The bottom nav must not appear on any session screen (`/s/<code>`, every view, including join, full, expired and not found, and the setup flow opened from Swipe again) or on any route that isn't a page (suggestions, photo, card, Google sign-in handlers).
- **R4** Tapping "Plans" must open the landing page (`/`) with the setup flow closed. Tapping "My interests" must open `/account/interests`. Tapping "My account" must open `/account`. What each destination shows (signed-in or signed-out views) is unchanged.
- **R5** The tab for the current screen must be marked as current, visually and for assistive technology (exactly one current tab): Plans on `/`, My interests on `/account/interests`, My account on `/account`.
- **R6** The nav must look and behave the same whether the person is signed in, signed out, or has never had an account. It must show no email, name, photo, sign-in state, badge or count.
- **R7** Rendering the nav must not read the sign-in, any account cookie, any session cookie or any stored data, and must not make any request of its own. The landing page must stay static (no per-person content).
- **R8** The system must not fetch an account screen before the person taps its tab (no prefetch of `/account` or `/account/interests`), so viewing the landing page never triggers an account token refresh.
- **R9** While the setup flow is open on the landing page (after "Start", through the Where step and the create), the bottom nav must be hidden; it shows again when the landing page is shown with the setup closed (D2).
- **R10** The landing page must no longer show its separate "Account" link; the "My account" tab replaces it. Everything else on the landing page is unchanged.
- **R11** The nav must stay at the bottom of the viewport and never cover content: the last item on each screen (button, link or text) must be fully visible and tappable when scrolled to the end, including on phones with a home indicator (bottom safe area).
- **R12** Each tab must be at least 48 × 48 px (`size-tap`), reachable and operable by keyboard in label order, show the global focus ring, and be announced as a link inside a navigation landmark named "Main" (proposed).
- **R13** All three labels must fit without truncation or wrapping at a 320 px wide viewport and at 200% text zoom must remain readable (wrapping allowed at 200%, no clipping).
- **R14** The nav's colours, type, radii and shadows must come from design-system tokens and work in both light and dark themes; it must follow the BottomNav component in the refreshed design snapshot (D5).
- **R15** Navigating with the nav must send nothing new to analytics: page views keep today's masked URLs (no query string or fragment), and no custom events or props are added.
- **R16** Tab links must carry no query string, fragment or identifier; their targets are exactly `/`, `/account/interests` and `/account`.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| None. The nav collects, stores and shows no personal data. | n/a | n/a | n/a |
| Current path (to mark the current tab) | The URL already loaded | Only the person's own browser | Not stored |

Analytics page views for `/`, `/account` and `/account/interests` already exist; the nav may make them more frequent but adds no new field.

## Privacy & safety review
1. **No personal data:** complies. The nav holds no data and shows no email, name, photo or sign-in state (R6, R7). No new exceptions; the existing exceptions (llm-call-log, real-places, area autocomplete, places-call-log, accounts) are untouched.
2. **Nobody sees anyone else's individual swipes:** complies. The nav never appears on session screens (R3) and links only to the landing and account screens.
3. **Results only after everyone finishes:** complies. No session data, counts or badges in the nav (R6); not on session screens (R3).
4. **Unguessable links; visitor sees only the occasion before joining:** complies. The join, full, expired and not-found screens are unchanged (R3), so a visitor with a link sees no nav, no account mention, and nothing beyond the occasion. Tab links carry no session code (R16).
5. **Short retention:** complies. Nothing is stored.
6. **Server-only data access:** complies. The nav makes no requests (R7) and reads no Supabase data. Because the nav doesn't read the sign-in, the accounts rules stay intact: sign-in is read only under `/account`, and the proxy still runs only on exactly `/account` and `/account/interests`. No prefetch of account screens (R8), so the proxy and token refresh run only when the person opens an account screen, as today.
7. **Analytics is cookieless and URL-masked:** complies. No custom events or props (R15); existing masking applies.

**Accounts rule "an account is never linked to a session":** complies. The nav is absent from every session screen, so a session page never links to or mentions an account (the existing check that session screens never say "account" keeps passing).

Abuse scenarios considered:
- **Someone with a session link learns the sender has an account:** prevented. The nav is not on any session screen and never reflects sign-in state, so nothing on a shared device or a screenshot reveals whether anyone is signed in (R3, R6).
- **Shared phone, previous person still signed in:** the nav shows no name, email or "signed in" mark (R6), so a glance at the landing page reveals nothing. Opening My account shows the signed-in account, exactly as today (accepted, unchanged by this feature).
- **Shoulder-surfing / screenshot of the landing page:** shows only three fixed labels.
- **Guest pushed to sign in:** the nav is never on join or swipe screens, so a guest is never invited to create an account mid-session.
- **Prefetch causing silent token refresh or a sign-out:** prevented by R8 (a lost rotated refresh token signs people out; CLAUDE.md gotcha).
- **Losing setup answers by mis-tapping the nav:** prevented by hiding the nav while setup is open (R9). (Losing them would be harmless for privacy; setup answers are only in React state.)
- Stalking, locating, catfishing, harassment and retaliation: not applicable; the feature has no user content, profiles or contact between people.

## Acceptance tests
- **AT1** (R1, R2, R5) Given a signed-out person, When they open `/`, Then a bottom nav shows "Plans", "My interests", "My account" in that order with "Plans" marked current, and the "Start" button and hero are as today.
- **AT2** (R2, R4, R5) Given a signed-out person on `/`, When they tap "My account", Then `/account` opens showing the existing signed-out view and the nav with "My account" current.
- **AT3** (R2, R4, R5) Given a signed-out person on `/`, When they tap "My interests", Then `/account/interests` opens showing the existing signed-out (sign-in) view and the nav with "My interests" current (D4).
- **AT4** (R2, R4, R5) Given a signed-in account holder, When they tap "My interests", Then their saved interests show with the nav, "My interests" current; When they then tap "Plans", Then `/` opens with the setup flow closed and "Plans" current.
- **AT5** (R2) Given `/account` in each of its states (couldn't check, sign-in unavailable on a preview deployment, deleted confirmation) and `/account/interests` in its load-failed state, When the screen renders, Then the nav is shown with the correct current tab.
- **AT6** (R3) Given a session link, When a visitor opens it (join view), and a participant opens it in each view (picks, waiting for cards, waiting for pool, swipe in rounds 1 and 2, done, results, full, expired, not found), Then no bottom nav is shown and the page contains no "Plans", "My interests" or "My account" tab.
- **AT7** (R3) Given a participant on the results screen, When they tap "Swipe again" and go through the setup steps, Then no nav is shown at any step.
- **AT8** (R6, R7) Given the same browser, When `/` is rendered signed out, then signed in, then after account deletion, Then the nav's markup is byte-identical in all three, contains no email, name, image or count, and the landing page response is the same static page.
- **AT9** (R7) Given the source, When the nav and landing page are scanned, Then they import nothing from the sign-in modules, read no cookies or headers, and the nav makes no fetch, Server Action call, storage access or logging (source scan, like the existing separation checks).
- **AT10** (R8) Given a person on `/` with network logging on, When the page loads and they hover or scroll the nav without tapping, Then no request to `/account` or `/account/interests` is made; When they tap "My account", Then exactly one navigation to `/account` happens.
- **AT11** (R8, accounts) Given the proxy configuration, When checked, Then it still matches exactly `/account` and `/account/interests` and nothing else.
- **AT12** (R9) Given a person on `/`, When they tap "Start", Then the nav is hidden on every setup step (occasion, who, when, day, where) and while the session is being created; When they reload `/`, Then the nav shows again with the setup closed.
- **AT13** (R10) Given `/`, When it renders, Then there is no separate "Account" link on the page other than the "My account" tab.
- **AT14** (R11) Given a 320 × 568 viewport and a 390 × 844 viewport with a bottom safe-area inset, When each of `/`, `/account` (signed out, signed in, deleted confirmation) and `/account/interests` (all tiles) is scrolled to the end, Then the last button or link is fully visible above the nav and tappable.
- **AT15** (R12) Given a keyboard user on `/account`, When they tab through the page, Then the three tabs receive focus in order with the global focus ring, each is announced as a link inside a "Main" navigation landmark, the current tab is announced as the current page, and each tab's hit area is at least 48 × 48 px.
- **AT16** (R13) Given a 320 px wide viewport, When any of the three screens renders, Then every tab label shows in full on one line; Given 200% text zoom, Then every label is readable and none is clipped.
- **AT17** (R14) Given light and dark system themes, When the nav renders, Then it uses only tokens (the design-system source scan passes) and the current-tab marking meets the snapshot's contrast rules in both themes.
- **AT18** (R15) Given production analytics, When a person moves `/` → `/account` → `/account/interests` → `/` with the nav, Then only page views with the URLs `/`, `/account`, `/account/interests` are sent, with no query, fragment or custom event.
- **AT19** (R16) Given the rendered nav, When its links are read, Then their targets are exactly `/`, `/account/interests` and `/account`.
- **AT20** (R4) Given a signed-in person on `/account/interests` with unsaved tile changes, When they tap "Plans", Then `/` opens and the unsaved changes are not saved (same as leaving by any link today; no prompt).
- **AT21** (R3, abuse) Given a signed-in person who shares a session link, When a guest opens it on another device, and when the creator opens it on the same device, Then neither screen shows any nav, account link or sign-in state.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1  | AT1 |
| R2  | AT1, AT2, AT3, AT4, AT5 |
| R3  | AT6, AT7, AT21 |
| R4  | AT2, AT3, AT4, AT20 |
| R5  | AT1, AT2, AT3, AT4 |
| R6  | AT8 |
| R7  | AT8, AT9 |
| R8  | AT10, AT11 |
| R9  | AT12 |
| R10 | AT13 |
| R11 | AT14 |
| R12 | AT15 |
| R13 | AT16 |
| R14 | AT17 |
| R15 | AT18 |
| R16 | AT19 |

## Proposed copy
- Tab labels: "Plans", "My interests", "My account". (Issue text; "My account" rather than today's "Account" link, which this replaces.)
- Navigation landmark name (screen readers only): "Main".
- Optional tab icons, if the refreshed snapshot's BottomNav uses them (its design decides): emoji to match the app's style and avoid an icon dependency, e.g. 🎲 Plans (the landing hero's emoji), ✨ My interests, 👤 My account. Icons are decorative (hidden from screen readers); the text label is always shown.
  - **Superseded (2026-11-26):** the refreshed snapshot's `BottomNav` uses inline SVG line icons (a die, a four-pointed sparkle, a head and shoulders; 2px stroke in `currentColor`, filled on the current tab), chosen by the user over emoji. No icon library or font. They stay decorative (`aria-hidden`), with the text label always shown.

## Assumptions
- **A3:** The existing "Back to start" and "Back to your account" links on the account screens stay for now; removing them is a later clean-up.
- **A4:** The nav is the same on phones and wider screens (fixed at the bottom, content column width), with no desktop variant.
- **A6:** Pages that show the nav keep their own content centred as today; the nav sits below it.
- A1, A2 and A5 of the first draft became decisions D2, D4 and D7.

## Open questions
None. All seven questions from the first draft were answered on 2026-11-25 (D1 to D7).

## History
- 2026-11-25 draft written (GitHub issue #17).
- 2026-11-25 revised: the user answered all seven open questions with the recommended options; recorded as D1 to D7, open questions removed. Still draft, awaiting approval.
- 2026-11-26 design snapshot refreshed with `BottomNav` (D5). The user chose its SVG line icons over the emoji suggested under *Proposed copy* (noted there). The snapshot pins `position: sticky` as the last child of a full-height page rather than A4's "fixed"; same visible result, never covers content (R11).
- 2026-11-27 R5 amended by my-plans: Plans is also current on `/account/plans`.
- 2026-11-28 R1, R2, R4, R5, R13 and R16 amended by group-profiles: a fourth tab, Friends (`/account/profiles`), between Plans and Interests; the My interests and My account tab labels shortened to “Interests” and “Account”; the side gutter narrowed to 8px with no gap; current on `/account/profiles`; all four labels must fit at 320 px.
- 2026-11-28 R9 extended by group-profiles: the nav is also hidden on `/account/profiles` while Plan for friends' selection or setup is open.
