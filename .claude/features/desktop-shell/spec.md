# Desktop shell: breakpoint, top nav, desktop actions, deck keyboard

Status: approved <!-- draft → approved (user only) → building → shipped -->
Slug: desktop-shell
Build order: new; PR 1 of 3 (desktop-shell → desktop-landing, desktop-wide-screens)
Depends on: tide (tokens, components, `design-system-scan.test.ts`), bottom-nav (tabs and rules), live-match (pop-up blocks keys), every screen that uses `ScreenActions`. Followed by desktop-landing and desktop-wide-screens, which both depend on this spec.

## References
- Preview: `.claude/features/desktop-layout/preview/index.html`.
- Tide snapshot (`.claude/features/design-system/reference/`): `brand-book.md` *Desktop*; `tokens.json` (`size-page`, `breakpoint-desktop`); `components/TopNav.md`; the *Desktop* notes in `BottomNav.md`, `Button.md` and `SwipeScreen.md` (keyboard hint).

## Decisions (owner, 2026-12-09)
- **D1** One responsive UI, not a second UI. Below the breakpoint every screen is pixel-identical to today (the later native app uses it).
- **D2** Breakpoint 1024 CSS px (`breakpoint-desktop`). Page width 864px (`size-page`): two 400px columns plus a 64px gap. Components keep their phone width.
- **D3** Desktop nav: "Swipe it out" as plain text (no Tide mark), in a floating glass capsule at page width, inset from the top; not a full-width band. Both nav forms are in the page and CSS shows exactly one, so there's always exactly one visible "Main" landmark. Never on session screens, `/f/<code>`, or while setup is open.
- **D4** On desktop, a screen's buttons sit 32px under the content, centred at column width, on every screen (wide screens included, in later PRs).
- **D5** Keyboard hint: yes. A small "← Pass · Like →" line under Pass and Like, at desktop width only.
- **D6** Keyboard fixes at every width: no swipe on an arrow key held with Alt, Ctrl, Meta or Shift, and no swipe on auto-repeat.
- **D7** Three PRs, one spec each: this one (shell), desktop-landing, desktop-wide-screens.
- **D8** (product manager, delegated by the owner in D5) The hint is hidden from assistive technology. Reason: Pass and Like are already named buttons, so the hint repeats them; a screen reader in browse mode uses the arrow keys itself, so "← Pass · Like →" read out would describe keys that don't do what it says; and the arrows as characters read badly ("left arrow Pass dot Like right arrow"). Screen-reader users get the shortcut from the buttons themselves instead (R15, D9).
- **D9** (owner, open question 1) Pass and Like announce their arrow-key shortcuts to screen readers at every width (R15).
- **D10** (owner, open question 2) A held Enter on a focused Pass or Like button records one swipe until released, at every width, in this PR (R19).
- **D11** (owner, at planning) The held-Enter guard also covers the live-match pop-up's button, and the shortcuts are announced with `aria-keyshortcuts` only, with no spoken description (R15, R19).

## Summary
PR 1 of the desktop work. It adds one breakpoint (1024px) and one page width (864px) to Tide and `globals.css`, shows the nav as a floating top capsule on desktop, puts a column screen's buttons 32px under its content on desktop, adds a desktop-only keyboard hint under Pass and Like, and fixes three deck keyboard bugs at every width (modifier keys, held arrow keys and a held Enter on Pass or Like). After this PR every screen works on desktop as a centred column; the wide landing and the wide results and My Plans come in PRs 2 and 3. Layout only: no new data, route, cookie or third party, and the server never learns the width.

## Problem & users
- **Anyone on a laptop or desktop** (creator, guest, visitor, account holder, friend): today a 400px phone column floats in a wide window, the nav capsule sits at the window's bottom edge, and buttons are pushed to the bottom, far from what they act on.
- **Creator and guests swiping with a keyboard:** Alt+Left (browser Back on Windows and Linux) also records a pass, and holding an arrow passes or likes a run of cards. A pass can't be undone and can cost the group a match. Nothing tells a desktop user that the arrows work.
- **Phone users and the later app:** must see exactly today's UI.

## Scope
**In scope**
- The refreshed Tide snapshot (desktop additions), committed in this PR, and the two tokens in `globals.css`.
- The 1024px breakpoint; the desktop top nav (`TopNav`); desktop action placement on column screens.
- The three deck keyboard fixes (every width) and the desktop-only keyboard hint.
- CLAUDE.md and scan-test wording changes (R18).

**Out of scope** (this feature)
- The wide landing (desktop-landing) and wide results and My Plans (desktop-wide-screens); until they ship, those screens are centred columns on desktop.
- Any phone-width visual change; native app, PWA; footer, Terms and Privacy pages, the D28 notice; SEO and marketing pages; theme toggle; any stored layout choice; keyboard shortcuts beyond the two arrows.
- Wide layouts for any other screen.

**Later**
- Wide Friends & groups and My account, if the column feels empty.
- A desktop footer for the Terms and Privacy links once those specs exist (D28).

## User stories
- As anyone on a laptop, I want the nav at the top and buttons next to the content, so the site feels made for my screen.
- As a guest on a computer, I want to know the arrow keys swipe, and never to pass a run of cards or record a pass by pressing Alt+Left.
- As a phone user, I want exactly today's UI.

## Requirements
**Breakpoint and parity**
- **R1** At viewport widths below 1024 CSS px, every screen must look and behave exactly as on `main` (layout, nav, spacing, content, order, motion). The only differences allowed below the breakpoint are non-visual: the keyboard fixes (R12, R13, R19) and the shortcut names on Pass and Like (R15).
- **R2** At viewport widths of 1024 CSS px and above, the desktop rules in this spec must apply. There must be exactly one width breakpoint for desktop rules, defined once from the `breakpoint-desktop` token.
- **R3** The layout must be decided only by CSS in the browser. The server must return the same HTML for every width and must never read the user agent, client hints, screen size or a stored layout preference. No cookie, storage entry, URL, query string, header or analytics event may carry the width or layout.
- **R4** A breakpoint must never change what a screen reveals: at every width a screen shows the same information, in the same reading order, with the same accessible names. The only differences allowed are the nav's form and position (R6) and the keyboard hint (R14, hidden from assistive technology).
- **R5** At every width there must be exactly one visible navigation landmark named "Main" on `/` (setup closed), `/account`, `/account/interests`, `/account/plans` and `/account/profiles` (setup closed), and none on any `/s/<code>` view, on `/f/<code>`, or while setup is open. Both nav forms are in the page; CSS hides the one that doesn't fit the width, removing it from the accessibility tree and tab order.

**Desktop nav**
- **R6** At desktop width the nav must be `TopNav` as in `TopNav.md`: a glass capsule at most 864px wide, centred, inset 12px from the top of the window (plus the safe-area inset) and 28px from its sides, sticky at the top as the page's first element, never a full-width band. At its start, "Swipe it out" as plain text linking to `/`, with no Tide mark, never marked current. At its end, the four tabs (Plans, Friends, Interests, Account) with the same labels, icons, order, destinations and current-tab rule as `BottomNav` (Plans current on `/` and `/account/plans`), icon beside label.
- **R7** `TopNav` must keep every bottom-nav rule: plain links to exactly `/`, `/account/profiles`, `/account/interests` and `/account` with no query or fragment and no prefetch; no badge, count, avatar, name or sign-in state (identical signed in, signed out and never signed in); never `brand`, the gradient or `focus` colours; no button, menu or search; never reads the sign-in or a cookie; no analytics; hidden while setup is open on `/` and on Friends & groups.

**Desktop placement**
- **R8** At desktop width, every screen (until PRs 2 and 3 make three of them wide) must be a 400px column centred horizontally under the top bar, or in the window where there's no nav, with content from the top as today. No row, card, field, button or deck is wider than 400px. The swipe screen's deck stays at most `size-deck` (500px) and 60vh tall, with Pass and Like below.
- **R9** At desktop width, a screen's trailing buttons must sit 32px under its last content, stacked full column width in today's order, centred at column width, never pinned to the window's bottom edge. Below the breakpoint they stay at the bottom as today.
- **R10** Every desktop layout must work fully by touch (landscape tablets reach 1024px): nothing appears only on hover, and every control keeps a target of at least 48 × 48px. Hover may only darken a nav tab's label to `ink`.
- **R11** At 200% browser zoom in a 1280px-wide window (640 CSS px), the phone layout must show, bottom nav and bottom actions included, and every screen must work.

**Deck keyboard**
- **R12** At every width, an arrow key pressed with Alt, Ctrl, Meta or Shift held must not record a swipe, and the browser's own action for that combination (for example Alt+Left, Back) must still happen.
- **R13** At every width, holding an arrow key down must record at most one swipe until the key is released and pressed again.
- **R14** At desktop width, every swipe screen (round 1 and round 2) must show the line "← Pass · Like →" under the Pass and Like buttons, styled as in `SwipeScreen.md`. It is text, not a control. Below the breakpoint it is not visible. At every width it is hidden from assistive technology (D8).
- **R15** At every width, the Pass and Like buttons must expose their keyboard shortcuts (left arrow, right arrow) to assistive technology, with no visual change (D9), so hiding the hint (D8) costs screen-reader users nothing.
- **R19** At every width, holding Enter (or Space) on a focused Pass or Like button must record at most one swipe until the key is released and pressed again (D10). A single press, a mouse click and a tap still record one swipe each, as today. The same held Enter must not dismiss the live-match pop-up ("It's a match!") that its swipe opened (D11).

**Design system and docs**
- **R16** Every Tide role must hold at every width: at most one primary button per screen (with its two existing exceptions); `shadow-button` only on the primary button; `shadow-card` only on deck cards and the live-match pop-up; glass only on the nav (bottom capsule or desktop top bar) and on Pass and Like; `like`/`pass` only in the deck; the Tide mark never in the nav; tokens only; the global focus ring; reduced motion (no press scale) and reduced transparency (solid `surface-raised` capsule) honoured in both nav forms.
- **R17** This PR must commit the refreshed Tide snapshot with the desktop additions, as reviewed by the owner, and add `size-page` (864px) and `breakpoint-desktop` (1024px) to `globals.css`, with `design-tokens.test.ts` passing against `tokens.json`. Every desktop rule built in PRs 1 to 3 comes from that snapshot. The snapshot must agree with D5: it shows the keyboard hint (see Conflicts).
- **R18** This PR must update CLAUDE.md and the scan tests in the same change:
  - CLAUDE.md design-system roles: glass "only on the nav (bottom capsule or desktop top bar) and the Pass and Like buttons"; the new tokens, the breakpoint rule, `TopNav`, and the desktop placement of `ScreenActions`.
  - The shell scan allows both nav forms on the five nav screens and still forbids either under `/s`, under `/f` and in the root layout.
  - The design-system scan allows the four existing `sm:grid-cols-3` tile grids (picks, My interests, profile editor, friend link form) and the desktop breakpoint, and fails on any other width breakpoint.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| None new | – | – | – |

The viewport width is read only by CSS in the browser. It's never sent to our server, stored, logged or put in analytics. Vercel Web Analytics' aggregate device type is unchanged; no custom event or prop is added.

## Privacy & safety review
1. **No personal data:** none collected, shown or stored. No new cookie, storage, header, URL parameter, route or third party. No exception added or changed.
2. **Nobody sees anyone else's individual swipes:** no view changes what it shows (R4). The keyboard fixes only reduce accidental passes.
3. **Results only after everyone finishes:** unchanged; no view reveals more or earlier at any width (R4). Group counts stay where they are.
4. **Unguessable links, fixed size, visitor sees only the occasion:** the join screen is the same column with the same content at every width. Neither nav form appears under `/s` (R5), so a session link reveals nothing about accounts.
5. **Short retention:** nothing new to retain.
6. **Server-only data access:** unchanged; the server can't tell desktop from phone (R3), so no data access depends on it.
7. **Analytics cookieless and URL-masked:** unchanged; no layout or width event (R3).

Abuse scenarios considered:
- **Device fingerprinting:** the server never learns the width and nothing stores it (R3).
- **A bigger screen leaking more** (who liked what, the occasion plus more on the join screen): forbidden by R4, checked at both widths (AT4, AT5).
- **Shoulder-surfing on a large or shared screen:** the deck stays phone-sized (R8); nothing new is shown. The session cookie on a shared computer is existing behaviour.
- **Accidental mass pass or pass on Back:** fixed by R12, R13, R19; a pass can't be undone.
- **Account presence leaking into a session through the top bar:** R5, R7 keep it off `/s` and free of sign-in state.
- **Harassment, stalking, catfishing, retaliation:** no communication, identity, location or reporting surface added; no new risk.

## Acceptance tests
Widths: 375px (phone), 1023px (just below), 1024px (at), 1440px and 2560px (desktop). Visual comparisons are manual (no browser test runner in the repo); structural rules are automated by source scans and unit tests where possible.

- **AT1** (R1) *Manual.* Given `main` and this branch, When every screen (landing, setup steps, each `/s/<code>` view including the live-match pop-up, `/f/<code>` states, `/account`, `/account/interests`, `/account/plans`, `/account/profiles` and their states) is opened at 375px and 1023px, Then screenshots match `main`.
- **AT2** (R2) *Manual.* Given `/account/plans`, When the window is resized from 1023px to 1024px, Then `TopNav` shows and `BottomNav` hides; When resized back to 1023px, Then today's layout returns, with no reload.
- **AT3** (R3) Given requests for `/`, `/account/plans` and an `/s/<code>` view with a desktop user agent and client hints, and with a phone user agent, When the HTML is compared, Then it's identical apart from per-request values; and a source scan finds no read of `user-agent`, `sec-ch-*` or viewport headers, and no new analytics event.
- **AT4** (R4) *Manual.* Given a visitor who hasn't joined, When the join screen opens at 375px and 1440px, Then both show only the occasion, with the same text and controls in the same order.
- **AT5** (R4) *Manual.* Given a group of 3 mid-swipe, When the swipe and done screens open at 375px and 1440px, Then the joined/finished counts are the same text at the same place in the reading order, and the accessibility trees match apart from the nav.
- **AT6** (R5) *Manual.* Given each of the five nav screens at 375px and 1440px, When the accessibility tree is read, Then exactly one navigation landmark named "Main" exists, and Tab reaches only that nav's links.
- **AT7** (R5, R7) Given the shell scan, When it runs, Then neither nav form is rendered under `/s`, under `/f` or in the root layout, and both forms appear together on the five nav screens.
- **AT8** (R5, R7) *Manual.* Given `/` and Friends & groups at 1440px, When "Start" or "Plan for friends" opens the setup, Then the top bar disappears; When the setup closes, Then it returns.
- **AT9** (R6) *Manual.* Given `/account/plans` at 1440px, When it renders and scrolls, Then the capsule is centred, 864px wide at most, 12px from the top, stays at the top while content scrolls under it, shows "Swipe it out" then the four tabs in order, and Plans is current (`aria-current="page"`, filled icon); "Swipe it out" has no mark and is never current.
- **AT10** (R6) *Manual.* Given `/` at 2560px, When it renders, Then the capsule is at most 864px wide and centred, and the strip beside it is plain `surface`, not a band.
- **AT11** (R7) Given `TopNav`'s source and a signed-in and signed-out render, When compared, Then the markup is identical, and it has no `brand` class, button, badge, name, avatar, cookie or sign-in read, and every link is a plain path with no query.
- **AT12** (R8) *Manual.* Given the join screen and the swipe screen at 1440 × 900px, When they render, Then each is a 400px column centred horizontally with content from the top, the deck is no taller than 500px or 60vh, with Pass and Like below; mouse drag past 100px, a click on Pass and ArrowRight each record a swipe as today.
- **AT13** (R9) *Manual.* Given the Who setup step and the share screen at 1440 × 1000px, When they render, Then their buttons sit 32px under the last content, column wide and centred; at 375px they stay at the bottom as today.
- **AT14** (R10) *Manual.* Given a 1180px landscape tablet or devtools touch emulation, When `/`, My Plans and a swipe screen are used by touch only, Then every action works, nothing needs hover, and every control is at least 48 × 48px.
- **AT15** (R11) *Manual.* Given a 1280px window at 200% zoom, When `/`, a swipe screen and results open, Then the phone layout shows (bottom nav, bottom actions, no hint) and everything works.
- **AT16** (R12) Given a swipe screen at any width (unit test of the key rule plus manual check), When Alt+ArrowLeft, Ctrl+ArrowRight, Meta+ArrowLeft or Shift+ArrowRight is pressed, Then no swipe is recorded and the card stays; and Alt+ArrowLeft still navigates back in the browser.
- **AT17** (R13) Given a swipe screen with 5 cards left, When ArrowLeft is held for 2 seconds with auto-repeat on, Then exactly one pass is recorded; When released and pressed again, Then a second pass is recorded.
- **AT18** (R13, live-match) Given a pair where the other person liked card 2 first, When the caller holds ArrowRight on card 2, Then one like is recorded, "It's a match!" shows, and the repeats don't swipe card 3.
- **AT19** (R12, R13) Given focus in a text field on a page with a deck, When an arrow key is pressed or held, Then no swipe is recorded (as today).
- **AT20** (R14) *Manual.* Given a swipe screen in round 1 and in round 2 at 1440px, When it renders, Then "← Pass · Like →" shows under Pass and Like as in `SwipeScreen.md`; at 1023px and 375px it isn't visible.
- **AT21** (R14, R15) *Manual.* Given a swipe screen at 1440px with a screen reader (VoiceOver or NVDA), When the screen is read, Then the hint is not announced, and Pass and Like announce their names plus their shortcut keys.
- **AT22** (R16) Given the design-system scan, When it runs, Then it passes: at most one primary button per screen, glass only on the two nav forms and Pass/Like, no Tide mark in `TopNav`, `shadow-*` roles unchanged, press scales paired with `motion-reduce:active:scale-100`, no `dark:` or palette classes.
- **AT23** (R16) *Manual.* Given reduced motion and reduced transparency on (macOS and Windows), at 1440px, When the top bar and deck are used, Then the bar is solid `surface-raised` with no blur and no press scale or fly-away plays.
- **AT24** (R17) Given PR 1, When reviewed, Then it contains the refreshed snapshot (tokens, `TopNav.md`, the desktop notes, the hint in `SwipeScreen.md` and `brand-book.md`), `globals.css` has `size-page` and `breakpoint-desktop`, and `design-tokens.test.ts` passes.
- **AT25** (R18) Given the design-system scan with a test fixture using `md:`, `lg:` or `sm:` outside the four tile grids, When it runs, Then it fails; with the four `sm:grid-cols-3` grids and the desktop breakpoint, it passes. CLAUDE.md carries the new glass wording, tokens and `TopNav`.
- **AT26** (R19) Given a swipe screen with 5 cards left and focus on Pass, When Enter is held for 2 seconds with auto-repeat on, Then exactly one pass is recorded; When released and pressed again, Then a second pass is recorded; the same holds for Like and for Space; a single click on Pass records one pass as today (unit test of the key rule plus manual check).

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1 | AT1 |
| R2 | AT2, AT25 |
| R3 | AT3 |
| R4 | AT4, AT5 |
| R5 | AT6, AT7, AT8 |
| R6 | AT9, AT10 |
| R7 | AT7, AT8, AT11 |
| R8 | AT12 |
| R9 | AT13 |
| R10 | AT14 |
| R11 | AT15 |
| R12 | AT16, AT19 |
| R13 | AT17, AT18, AT19 |
| R14 | AT20, AT21 |
| R15 | AT21 |
| R16 | AT22, AT23 |
| R17 | AT24 |
| R18 | AT7, AT25 |
| R19 | AT26 |

## Proposed copy
- Keyboard hint (desktop only, hidden from assistive technology): "← Pass · Like →".
- Top bar name: "Swipe it out".

## Assumptions
None open.

## Open questions
None. Answered by the owner on 2026-12-09: open question 1 (D9, R15) and open question 2 (D10, R19).

## Conflicts with existing principles, docs and code
- **Privacy & safety principles:** none, provided R3 and R4 hold.
- **Snapshot vs. D5:** resolved. `brand-book.md` and `SwipeScreen.md` now carry the keyboard hint, and the snapshot README marks the desktop additions as approved by the owner.
- **CLAUDE.md:** "glass … only on the bottom nav capsule", "Never render it under `/s` or in the root layout" (bottom nav only), `ScreenActions` as "the thumb-first bottom group", and `BottomNav` as "the app's only drawn icons" all need desktop wording (R18).
- **Code:** `swipe-deck.tsx`'s window `keydown` listener ignores modifiers and auto-repeat (R12, R13); Pass and Like record a swipe on every click, including the repeated clicks a held Enter or Space can fire (R19). `ScreenActions` uses `mt-auto` (bottom of the column). `design-system-scan.test.ts` allows glass only in `bottom-nav.tsx` and the action buttons; `shell-scan.test.ts` names only `bottom-nav.tsx`.

## History
- 2026-12-09 draft written, split from the desktop-layout draft after the owner answered every open question (D1 to D7).
- 2026-12-09 owner answered open questions 1 (D9: Pass and Like announce their arrow keys) and 2 (D10: a held Enter records one swipe, new R19, AT26); approved.
- 2026-12-09 owner answered the planning questions (D11): `aria-keyshortcuts` only; the held-Enter guard also covers the live-match pop-up (R19 widened).
