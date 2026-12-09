# Desktop layout: one responsive UI (website first)

Status: draft <!-- draft → approved (user only) → building → shipped -->
Slug: desktop-layout
Build order: new
Depends on: tide (tokens, components, `design-system-scan.test.ts`), bottom-nav (the four tabs and their rules), plan-setup (setup steps, results), planner and plan-swap ("Your plan", "Also a match"), my-plans (`/account/plans`), group-profiles and shared-link-profiles (Friends & groups, `/f/<code>`), accounts (`/account`). **Needs a refreshed Tide snapshot before anything is built (R20, open question 1).**

## Decision (user, 2026-12-09)
- **D1** The product launches as a website first; the native app comes later. There is **one responsive UI**, not a second UI: at phone widths every screen stays exactly as today (the later app uses this), and at desktop and laptop widths the same screens get a website layout.

## Summary
Below one desktop breakpoint nothing changes. At or above it, the four nav screens get a top navigation bar instead of the bottom capsule, the landing page gets a wide hero that explains Create → Share → Swipe → Match, and three screens use the width (landing, results with a plan, My Plans). Every other screen keeps today's centred 400px column, with its buttons placed under the content instead of at the bottom of the window. This is layout only: no new data, cookies, analytics, routes or third parties, and the server never knows the screen width. The request is several pieces of work, so it ships in 3 PRs (see *Scope*).

## Problem & users
- **Creator-to-be on a laptop or desktop** (anyone on `/`): today they get a 400px phone column in the middle of a wide window, a nav capsule floating at the bottom of the screen and buttons pushed to the bottom edge, far from the content they belong to. Nothing on the page explains what the product does beyond "Can't decide what to do? Swipe it out."
- **Account holder on a computer:** My Plans shows Upcoming and Past as one long column; there's room to show both at once.
- **Creator and guests on results:** "Your plan" and "Also a match" are stacked; on a wide screen they fit side by side, which makes swapping a block easier to follow.
- **Guest / visitor opening a session link on a computer:** the swipe deck works today with a mouse (drag, click on Pass/Like) and arrow keys, but two keyboard gaps matter more on desktop (R17, R18).
- **Friend (link holder) on `/f/<code>`:** short form; stays a column.
- **Later app users:** must see exactly today's phone UI.

## What exists today (checked in code, 2026-12-09)
- Every page uses `SCREEN_MAIN` / `SCREEN_BODY` (`src/app/screen-column.ts`): a column at most `size-column` (400px), 28px gutters, 48px top and bottom.
- `BottomNav` (`src/app/shell/bottom-nav.tsx`) is a sticky glass capsule, rendered by `AppShell` on `/account`, `/account/interests`, `/account/plans` (current tab Plans) and by `LandingShell`/`SetupShell` on `/` and `/account/profiles`, hidden while setup is open.
- `ScreenActions` pushes trailing buttons to the bottom of the column (`mt-auto`, thumb-first).
- The only width breakpoints in the app are four `sm:grid-cols-3` tile grids (Tailwind's default 640px: picks, My interests, the profile editor, the friend link form). `tall` (min-height 800px) is the only custom media variant. Tide has no width breakpoint, page width or desktop layout.
- The deck (`swipe-deck.tsx`) supports pointer drag (mouse included, through pointer events), click on Pass and Like, and a window-wide `keydown` listener: ArrowRight likes, ArrowLeft passes, blocked while the live-match pop-up is open. The listener ignores neither modifier keys nor auto-repeat.
- The live-match pop-up is already a centred dialog, at most `size-column` wide.

## Scope
**In scope**
- One desktop breakpoint and one page-width limit, defined as Tide tokens in a refreshed snapshot.
- A desktop variant of the nav (top bar) with the same four tabs and rules.
- Desktop placement of trailing actions (under the content, not at the window's bottom edge).
- Wide desktop layouts for: landing (setup closed), results with a plan, My Plans.
- Every other screen: today's centred column at desktop width (screen table below).
- Two deck keyboard fixes that apply at every width (R17, R18).

**PR split (proposed)**
1. **PR 1, shell:** snapshot refresh (breakpoint, page width, desktop nav, desktop layouts for all three wide screens, so the design is reviewed once), the desktop nav, desktop action placement, deck keyboard fixes. After PR 1 every screen works on desktop as a column.
2. **PR 2, landing:** the wide hero with the Create → Share → Swipe → Match explainer.
3. **PR 3, wide screens:** results with a plan, and My Plans.

**Out of scope** (this feature)
- A second, separate UI; any change to phone-width layouts or behaviour (except R17, R18, which change only keyboard handling).
- Native app, PWA, install prompts.
- Terms of Use and Privacy Policy pages, a footer to link them, or the D28 location/data notice (each needs its own spec; a desktop footer is a natural home later).
- SEO, meta tags, marketing pages, blog, pricing.
- New content or copy on any screen except the landing explainer.
- A larger or multi-card deck, hover previews, keyboard shortcuts beyond the arrows (and Tab/Enter as today).
- A theme toggle, print styles, any setting that stores a layout choice.
- Wide layouts for Friends & groups, My interests, My account, the setup steps and every session screen other than results (they stay columns).

**Later**
- Wide Friends & groups (list beside the editor) and My account, if the column feels empty.
- A desktop footer carrying the Terms and Privacy links once those specs exist (D28).
- A keyboard hint on the deck (open question 7).
- Results without a plan as a two-column grid of match rows.

## Screens at desktop width
Every screen, by route and view. "Column" means today's centred 400px column under the desktop rules R8 and R9; "Wide" means a layout up to the page width (R10).

| Screen | Nav at desktop | Desktop layout |
|---|---|---|
| `/` landing, setup closed | top bar | **Wide**: hero + explainer (R12) |
| `/` setup open (Who, occasion, When, Which day?, Where) | none | Column |
| `/account/plans` My Plans (list, empty, Show matches) | top bar (Plans current) | **Wide**: Upcoming beside Past (R14) |
| `/account/plans` load failed | top bar | Column |
| `/account/profiles` Friends & groups (list, editor, Ask a friend, link share, load failed) | top bar | Column |
| `/account/profiles` Plan for friends setup | none | Column |
| `/account/interests` My interests (signed in, signed out, load failed) | top bar | Column (tile grid as today) |
| `/account` (signed out, signed in, deleted, couldn't check, unavailable) | top bar | Column |
| `/f/<code>` friend link (form, saved, link gone) | none | Column |
| `/s/<code>` join, full, expired, not found, moved | none | Column |
| `/s/<code>` share, picks, waiting_picks, waiting_pool, waiting (both rounds) | none | Column |
| `/s/<code>` swipe (round 1 and 2), finish-swiping repair | none | Column; deck at today's size (R16) |
| `/s/<code>` live-match pop-up | none | Unchanged centred dialog |
| `/s/<code>` results, match, with "Your plan" | none | **Wide**: plan beside "Also a match" (R13) |
| `/s/<code>` results, match, no plan; no-match screen with near-misses | none | Column |
| `/s/<code>` Swipe again setup, dead-end "Start" setup | none | Column |
| Loading fallback (`Loading…`) | as its page | Column |

## User stories
- As a creator-to-be on a laptop, I want the home page to look like a website and tell me how it works, so I trust it enough to start a plan.
- As an account holder on a computer, I want the nav at the top and my upcoming and past plans side by side, so the site feels made for my screen.
- As a guest on a computer, I want to swipe with the arrow keys or the mouse without accidentally passing a run of cards.
- As someone who later uses the app on a phone, I want exactly today's UI.

## Requirements
**Breakpoint and parity**
- **R1** At viewport widths below the desktop breakpoint, every screen must look and behave exactly as today (layout, nav, spacing, content, order, motion). **Assumption A1:** the breakpoint is 1024 CSS px (open question 3).
- **R2** At or above the breakpoint, each screen must use the desktop layout in the screen table.
- **R3** The layout must depend only on the browser's viewport width, decided in the browser. The server must return the same HTML for every width and must never read the user agent, client hints, screen size or any stored layout preference. No cookie, storage, URL, query string or analytics event may carry the layout or width.
- **R4** A breakpoint must never change what a screen reveals: at every width a screen shows the same information, in the same reading order, with the same accessible names. The only differences allowed are the nav's position and look (R6) and the landing explainer (R12).
- **R5** At any width there must be exactly one navigation landmark named "Main" on `/` (setup closed), `/account`, `/account/interests`, `/account/plans` and `/account/profiles` (setup closed), and none on any `/s/<code>` view, on `/f/<code>`, or while setup is open.

**Desktop nav**
- **R6** At desktop width the nav must be a top bar, sticky at the top of the window, holding the same four tabs (Plans, Friends, Interests, Account) in the same order with the same labels, icons, destinations and current-tab rule (Plans is current on `/` and `/account/plans`). **Assumption A2:** the bar also shows "Swipe it out" as text at its start, linking to `/` (open question 2).
- **R7** The desktop nav must keep every bottom-nav rule: plain links with no prefetch, no badge, count, avatar, name or sign-in state, identical signed in and out, never `brand`, the gradient or `focus` colours, no button, no analytics, never reads the sign-in or a cookie, hidden while setup is open on `/` and Friends & groups.

**Desktop placement**
- **R8** At desktop width a screen's trailing actions (`ScreenActions`) must sit `space-8` below the screen's content, not at the bottom edge of the window. **Assumption A3** (open question 6).
- **R9** At desktop width a column screen must be centred horizontally under the top bar (or in the window, where there's no nav) at today's 400px width, with content from the top as today.
- **R10** Wide layouts must be centred and at most the page width. **Assumption A4:** page width 1120px including gutters, set as a Tide token in the snapshot.
- **R11** Every desktop layout must work fully by touch (tablets in landscape reach the breakpoint): no control appears only on hover, and every control keeps a tap target of at least 48 × 48px.

**Wide screens**
- **R12** At desktop width the landing page (setup closed) must show a hero with today's heading, subtitle, Tide mark and the "Start" button and "My Plans" link, beside or above an explainer of four steps (Create, Share, Swipe, Match) with the proposed copy below. "Start" stays the only primary button. Opening the setup replaces the hero and explainer with the setup column, exactly as today. Below the breakpoint the explainer does not appear (R1).
- **R13** At desktop width, a results screen with "Your plan" must show "Your plan" first (start side) and "Also a match" beside it. Swapping a block must keep working, with rows moving between the two columns. The header, matches-only rules (no counts, names or unanimous marks), "Save to My Plans" and "Start a new one" are unchanged and span the layout. Results without "Your plan" and the no-match screen stay columns.
- **R14** At desktop width, My Plans must show Upcoming and Past side by side (Upcoming first). An empty list keeps its empty text in place. "Open here", Invite, Remove and Show matches behave as today.

**Deck**
- **R15** At desktop width the swipe screen must keep the deck centred and at today's size (at most `size-deck` and 60vh tall, column wide), with Pass and Like below it.
- **R16** A guest or creator on a computer can swipe by mouse drag, by clicking Pass or Like, and with the arrow keys (right likes, left passes), as today.
- **R17** At every width, an arrow key pressed together with Alt, Ctrl, Meta or Shift must not record a swipe (Alt+Left is the browser's Back on Windows and Linux, and today it also records a pass).
- **R18** At every width, holding an arrow key down must record at most one swipe until the key is released (today auto-repeat passes or likes a run of cards).

**Design system**
- **R19** Every role rule must hold at every width: at most one primary button per screen (and its two existing exceptions), the nav never `brand`, `shadow-button` only on the primary button, `shadow-card` only on deck cards and the live-match pop-up, `like`/`pass` only in the deck, tokens only, the global focus ring, reduced motion and reduced transparency honoured. Glass is allowed on the nav in either position (the top bar is the bottom capsule's desktop form) and on Pass and Like, nowhere else.
- **R20** The desktop design (breakpoint token, page-width token, the desktop nav, the three wide layouts, and the desktop action placement) must come from a refreshed Tide snapshot committed in PR 1, before any desktop UI is built. CLAUDE.md's design-system section and the scan tests are updated in the same PR.
- **R21** At 200% browser zoom on a 1280px-wide window (an effective 640px), the phone layout must show and every screen must work.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| None new | – | – | – |

The viewport width is read only by the browser's CSS (and, if needed, client-side layout code). It's never sent to our server, stored, logged or put in analytics events. Vercel Web Analytics already reports device type and browser in aggregate; that's unchanged and no custom event or prop is added.

## Privacy & safety review
1. **No personal data:** none collected, shown or stored. No new cookie, storage, header, URL parameter or third party. The landing explainer is static copy. No exception added or changed.
2. **Nobody sees anyone else's individual swipes:** results show the same matches, with no counts, names or unanimous marks, at every width (R4, R13). The two-column results only rearrange "Your plan" and "Also a match", both already shown to every participant.
3. **Results only after everyone finishes:** no view changes what it reveals or when (R4). Group counts appear exactly where they do today.
4. **Unguessable links, fixed group size, visitor sees only the occasion:** the join screen is the same column with the same content at every width (R4). Session screens never show the nav at any width (R5), so a session link reveals nothing about accounts.
5. **Short retention:** nothing new to retain.
6. **Server-only data access:** unchanged. No new route, action or fetch. The server can't tell desktop from phone (R3), so no data access can depend on it.
7. **Analytics is cookieless and URL-masked:** unchanged; no custom event or prop for layout or width (R3).

Abuse scenarios considered:
- **Fingerprinting or tracking by device:** the server never learns the width and nothing stores it (R3).
- **A layout leaking more on a big screen** (for example, showing who liked what in a wide table, or the occasion on a wider join screen): forbidden by R4; tested at both widths (AT5, AT6, AT7).
- **Shoulder-surfing on a large or shared screen** (office monitor, projector): the swipe deck stays phone-sized (R15) and results show only what they show today. The session cookie persisting on a shared computer is existing behaviour, not changed here.
- **Accidental mass pass** from a held arrow key, or a pass recorded while pressing Alt+Left to go back: a pass can't be undone and may cost a match the group wanted. Fixed by R17 and R18.
- **Account presence leaking into a session** through the desktop nav: R5 and R7 keep the nav off every `/s/<code>` view and free of sign-in state.
- **Harassment, stalking, catfishing, retaliation:** this feature adds no communication, identity, location or reporting surface; no new risk found.

## Acceptance tests
Widths used: 375px (phone), 1023px (just below), 1024px (at), 1440px (desktop). Visual comparisons against `main` are manual checks (the repo has no browser test runner); structural rules are automated where a source scan or unit test can check them.

- **AT1** (R1) Given `main` and this branch, When every screen in the table is opened at 375px and at 1023px, Then screenshots match `main` (manual check; same layout, nav, spacing and order).
- **AT2** (R1, R2, A1) Given the landing page, When the window is resized from 1023px to 1024px, Then the top bar and the wide hero appear; When it's resized back to 1023px, Then today's bottom capsule and hero return with no reload.
- **AT3** (R3) Given two requests for `/`, `/account/plans` and an `/s/<code>` view, one with a desktop user agent and client hints and one with a phone user agent, When the HTML is compared, Then it is byte-identical apart from per-request values (nonce, streamed data); and a source scan finds no read of `user-agent`, `sec-ch-*` or viewport headers.
- **AT4** (R3) Given any screen at 1440px, When the page is used and the window resized, Then no cookie, `localStorage`/`sessionStorage` entry, URL change or analytics event is created for layout (manual check in devtools; scan: no custom analytics event added).
- **AT5** (R4) Given a guest who hasn't joined, When the join screen opens at 375px and 1440px, Then both show only the occasion, the same text and the same controls in the same order.
- **AT6** (R4, R13) Given a finished group of 4 with matches and a plan, When results open at 375px and 1440px for the same participant, Then the same matches, plan blocks, "Also a match" rows and buttons appear, with no counts, names or unanimous marks, and the DOM reading order is the same.
- **AT7** (R4) Given a group of 3 mid-swipe, When the swipe and done screens open at 375px and 1440px, Then the joined/finished counts are the same text in the same place in the reading order.
- **AT8** (R5) Given each of `/`, `/account`, `/account/interests`, `/account/plans`, `/account/profiles` at 375px and 1440px, When the accessibility tree is read, Then exactly one navigation landmark named "Main" exists.
- **AT9** (R5, R7) Given any `/s/<code>` view or `/f/<code>` at 1440px, When the page renders, Then no nav is present (shell scan extended to the desktop nav).
- **AT10** (R5, R7) Given `/` and Friends & groups at 1440px, When "Start" or "Plan for friends" opens the setup, Then the top bar disappears; When the setup is closed, Then it returns.
- **AT11** (R6) Given `/account/plans` at 1440px, When the page renders, Then the top bar is at the top of the window, stays there while scrolling, shows the four tabs in order, and Plans is marked current (`aria-current="page"`, filled icon).
- **AT12** (R7) Given a signed-in and a signed-out visitor at 1440px, When `/` renders, Then the top bar markup is identical and has no `brand` class, button, badge, name or avatar; every tab is a plain link to its path with no query.
- **AT13** (R8) Given the Who setup step at 1440 × 1000px, When it renders, Then its buttons sit `space-8` below the last choice, not at the window's bottom edge; at 375px they stay at the bottom as today.
- **AT14** (R9) Given the join screen at 1440px, When it renders, Then the content is a 400px column centred horizontally, starting from the top.
- **AT15** (R10) Given the landing page at 2560px, When it renders, Then the wide content is centred and no wider than the page-width token.
- **AT16** (R11) Given a 1180px-wide touch tablet (or devtools touch emulation) in landscape, When the landing page, My Plans and results with a plan are used by touch only, Then every action works, nothing depends on hover, and every control is at least 48 × 48px.
- **AT17** (R12) Given the landing page at 1440px, When it renders, Then the hero shows the heading, subtitle, Tide mark, "Start" (the only primary button) and "My Plans", plus the four explainer steps with the proposed copy; When "Start" is pressed, Then the hero and explainer are replaced by the Who step column.
- **AT18** (R12, R1) Given the landing page at 375px, When it renders, Then no explainer appears and the page matches `main`.
- **AT19** (R13) Given results with a 3-block plan and 2 "Also a match" rows at 1440px, When a block is tapped and an "Also a match" row swapped in, Then the swapped row moves between columns, the plan updates as today, and no request, storage or URL change happens.
- **AT20** (R13) Given results with matches but no plan, and the no-match screen with near-misses, at 1440px, When they render, Then each is today's centred column.
- **AT21** (R14) Given a holder with 2 upcoming and 3 past plans at 1440px, When My Plans renders, Then Upcoming and Past are side by side with Upcoming first; Given 0 upcoming plans, Then the Upcoming column shows today's empty text; "Open here", Invite, Remove and Show matches work as today.
- **AT22** (R15, R16) Given a swipe screen at 1440 × 900px, When it renders, Then the deck is centred, no taller than 500px or 60vh, column wide, with Pass and Like below; When a card is dragged with the mouse past 100px, Then it commits as on a phone; When Pass is clicked, Then a pass is recorded; When ArrowRight is pressed, Then a like is recorded.
- **AT23** (R17) Given a swipe screen at any width, When Alt+ArrowLeft, Ctrl+ArrowRight, Meta+ArrowLeft or Shift+ArrowRight is pressed, Then no swipe is recorded and the current card stays.
- **AT24** (R18) Given a swipe screen with 5 cards left, When ArrowLeft is held for 2 seconds (auto-repeat on), Then exactly one pass is recorded; When it's released and pressed again, Then a second pass is recorded.
- **AT25** (R18, live-match) Given a pair where the other person liked card 2 first, When the caller holds ArrowRight on card 2, Then one like is recorded, the "It's a match!" pop-up shows, and repeats don't swipe card 3 behind it.
- **AT26** (R19) Given the design-system scan, When it runs on the branch, Then it passes with: at most one primary button per screen at both widths, glass only on the nav (either form) and Pass/Like, no breakpoint other than the desktop token used for desktop rules (the existing four `sm:grid-cols-3` excepted), no `dark:` or palette classes.
- **AT27** (R20) Given PR 1, When it's reviewed, Then it contains the refreshed snapshot (breakpoint and page-width tokens in `tokens.json`, a desktop nav component, the three wide layouts and the action placement), `design-tokens.test.ts` passes against it, and CLAUDE.md's design-system section names the new tokens and roles.
- **AT28** (R21) Given a 1280px-wide window at 200% zoom, When the landing page, a swipe screen and results open, Then the phone layout shows (bottom capsule, thumb-first actions) and everything works.
- **AT29** (R19) Given macOS and Windows with reduced motion and reduced transparency on, at 1440px, When the top bar and deck are used, Then the bar is solid `surface-raised` and no press scale or fly-away plays.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1 | AT1, AT2, AT18 |
| R2 | AT2 |
| R3 | AT3, AT4 |
| R4 | AT5, AT6, AT7 |
| R5 | AT8, AT9, AT10 |
| R6 | AT11 |
| R7 | AT9, AT10, AT12 |
| R8 | AT13 |
| R9 | AT14 |
| R10 | AT15 |
| R11 | AT16 |
| R12 | AT17, AT18 |
| R13 | AT6, AT19, AT20 |
| R14 | AT21 |
| R15 | AT22 |
| R16 | AT22 |
| R17 | AT23 |
| R18 | AT24, AT25 |
| R19 | AT26, AT29 |
| R20 | AT27 |
| R21 | AT28 |

## Proposed copy
Landing explainer (desktop only, R12). It must stay true for pairs, groups of 3 to 6 and solo, and must not overstate privacy (in groups of 4 to 6 a match can include someone's pass):

- **Create** · "Say who's coming, when and where. Takes a minute."
- **Share** · "Send the link. Friends join in their browser, no app or account."
- **Swipe** · "Everyone swipes their own cards, on their own."
- **Match** · "See what most of you liked. Nobody sees anyone's swipes."

## Assumptions
- **A1:** One desktop breakpoint at 1024 CSS px; below it, today's UI (R1). Tablets in portrait get the phone UI; tablets in landscape get the desktop UI by touch (R11).
- **A2:** The desktop nav is a sticky top bar: "Swipe it out" as text linking to `/` at the start, the four tabs (icon beside label) at the end, in the glass capsule style (R6, R19).
- **A3:** At desktop width, trailing actions follow the content (`space-8` below) rather than sitting at the window's bottom edge (R8).
- **A4:** Wide layouts are at most 1120px wide including gutters, as a new size token (R10).
- **A5:** Only landing, results with a plan and My Plans go wide in this feature; every other screen stays a 400px column (screen table).
- **A6:** The deck keyboard fixes (R17, R18) apply at every width, because keyboards also exist on phones and tablets; they change no visuals, so R1's parity holds visually.
- **A7:** The existing `sm:grid-cols-3` tile grids (640px) stay as they are; new desktop rules use only the desktop breakpoint.
- **A8:** No keyboard hint on the deck in this feature (open question 7).

## Open questions
1. **How is the desktop design defined?** Tide has no breakpoint, page width or desktop layout, and CLAUDE.md requires design changes to arrive as a refreshed snapshot.
   - (a) **Recommended:** the owner adds the breakpoint and page-width tokens, a desktop nav component and the three wide layouts to the Tide artifact; the refreshed snapshot is committed in PR 1, and nothing is built before it (same as bottom-nav D5).
   - (b) An agent drafts the desktop additions into the snapshot from this spec; the owner reviews them in PR 1.
   - (c) Build from this spec's words, then refresh the snapshot to match afterwards (breaks the "snapshot first" rule).
2. **What does the nav become on desktop?**
   - (a) **Recommended:** a sticky top bar: "Swipe it out" at the start, the four tabs at the end, glass like today's capsule.
   - (b) The same top bar without the "Swipe it out" name.
   - (c) A left sidebar with the four tabs stacked.
   - (d) Keep today's bottom capsule at every width.
3. **Where is the desktop breakpoint?**
   - (a) **Recommended:** 1024px: laptops and desktops get the website; phones and portrait tablets keep today's UI; landscape tablets get the website by touch.
   - (b) 768px: portrait tablets get the website too.
   - (c) 1280px: only larger laptops and desktops; most 13-inch laptops at default scaling still get it, small ones may not.
4. **Which screens go wide in this feature?**
   - (a) **Recommended:** landing, results with a plan ("Your plan" beside "Also a match") and My Plans (Upcoming beside Past); everything else stays a centred column.
   - (b) Also Friends & groups (the list beside the editor).
   - (c) Landing only; the rest later.
5. **Landing explainer: where does it show, and with what copy?**
   - (a) **Recommended:** desktop only, the four steps with the proposed copy; the phone landing stays exactly as today.
   - (b) On phones too (changes the phone UI, which D1 rules out unless you say so).
   - (c) No explainer; only a wider hero.
6. **Where do a column screen's buttons go on desktop?**
   - (a) **Recommended:** just under the content (32px below), so they're near what they act on.
   - (b) At the bottom of the window, as on phones.
7. **Should the deck show a keyboard hint on desktop?**
   - (a) **Recommended:** no hint for now; Pass and Like are visible buttons and the arrows work without being taught.
   - (b) A small "← Pass · Like →" line under the buttons at desktop width only.
8. **The two deck keyboard fixes (modifier keys, held key): at which widths?**
   - (a) **Recommended:** every width; nothing on screen changes, and keyboards exist on phones and tablets too.
   - (b) Leave the deck's keyboard handling exactly as today.
9. **Is the 3-PR split right?**
   - (a) **Recommended:** PR 1 snapshot + desktop nav + action placement + keyboard fixes; PR 2 landing hero; PR 3 results and My Plans.
   - (b) One PR for everything.
   - (c) A PR per screen.

## Conflicts with existing principles, docs and code
- **None with the privacy & safety principles**, provided R3 and R4 hold.
- **CLAUDE.md, Design system → Roles:** "glass … only on the bottom nav capsule and the Pass and Like buttons" must become "on the nav (bottom capsule or desktop top bar)"; `design-system-scan.test.ts`'s glass rule and `shell-scan.test.ts` change to match (R19, R20).
- **CLAUDE.md, Layout, and brand book *Spacing and layout* / *Navigation*:** "One centred column, at most `size-column`", "Thumb-first. Primary actions sit at the bottom", and "BottomNav … at the bottom of those four screens" are phone rules; the snapshot must add the desktop counterparts.
- **bottom-nav spec and `BottomNav.md`:** "Never `position: fixed`" / sticky bottom stays true below the breakpoint; the desktop nav is a new form of the same component with the same rules (R7).
- **Existing breakpoint:** four tile grids already use Tailwind's default `sm:` (640px) inside the 400px column (A7). The scan should allow those and forbid other ad-hoc breakpoints.
- **Deck keyboard (code):** the `keydown` listener in `swipe-deck.tsx` ignores modifier keys and auto-repeat, so Alt+Left (browser Back) records a pass and a held arrow swipes a run of cards (R17, R18).

## History
- 2026-12-09 draft written (one responsive UI, user decision D1).
