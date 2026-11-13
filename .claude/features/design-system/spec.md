# Design system: restyle the app to "Swipe it out"

Status: approved <!-- draft → approved (user only) → building → shipped -->
Slug: design-system
Build order: #3 (new; after core-loop and preferences)
Depends on:
- core-loop (shipped) and preferences (shipped). This feature restyles their screens and changes none of their behaviour.
- The design-system snapshot in `.claude/features/design-system/reference/`. It was taken 2026-11-12 and refreshed the same day: that refresh added `PickTile` and `TextField` and aligned the deck behaviour with the app (D8, D12).

## Summary
The user has designed a design system, "Swipe it out", and the live app is restyled to follow it on every screen: the landing page, every `/s/[code]` view and the `Loading…` fallback. The changes are:
- a deeper hot-pink → tangerine brand gradient that passes 4.5:1 with white text;
- a neutral grey Pass and a deeper green Like;
- Bricolage Grotesque, self-hosted at build time (the app renders Arial today);
- warm surfaces, and a full dark theme that follows the system setting.

Copy, behaviour, swipe mechanics, Server Actions, data and the database don't change, and nothing new is collected or requested from a third party. The picks screen follows two components added to the design system for it, `PickTile` and `TextField`.

## Problem & users
Roles (from CLAUDE.md): **creator**, **guest** and **visitor**. All three see restyled screens, and none of them gets a new capability.

What goes wrong today:
- **Contrast.** The primary button's white label is 3.6:1 on pink-500 and 2.4:1 on orange-400, below 4.5:1. The emerald Like and YES (2.5:1 on white) fail too.
- **Pass reads as an alarm.** Pass is red/rose, but "no" should feel neutral (principle 2: people can say no without pressure).
- **Wrong font.** `globals.css` sets `font-family: Arial`, which overrides the Geist that `layout.tsx` loads. The app renders Arial while downloading a font it never uses.
- **Inconsistent styling.** Text colour is faded with opacity (`foreground/50`–`/70`), so secondary text varies in contrast. Error text is a hard-coded `red-600`.
- **Partial dark theme.** Only the page background and text switch in dark mode. Cards use the page background, and gradients and rings are tuned for light mode only.
- **Accessibility gaps.** Focus rings appear only on the picks chips, and the swipe "Retry" button is under 48px tall.

## Scope
**In scope**
- Design tokens (colour with light and dark values, type, spacing, radius, shadow, size) taken into the app's styling. The values must match the snapshot.
- Bricolage Grotesque as the only font, self-hosted. Geist and Geist Mono are removed.
- A dark theme that follows `prefers-color-scheme`.
- Restyling every screen and transient state:
  - the landing page;
  - the join, share, picks, waiting-for-picks, swipe, waiting, results, not-found, expired and full views;
  - the finish-swiping repair, the `Loading…` fallback, "Saving…" and "All done!";
  - the copy and save error states.
- Porting the design system's ten components into the app's own Tailwind v4 and TSX conventions, as reference designs, not a runtime dependency. They are Button, ActionButton, Chip, ActivityCard, SwipeDeck, ResultRow, LinkBox, ScreenHeader, PickTile and TextField.
- Updating CLAUDE.md in the build PR (R17).

**Out of scope** (this feature)
- Any change to copy, including headings, button labels, aria-labels, helper text, error text and emoji (D13).
- Any change to behaviour:
  - routes, Server Actions, data, the database, caching headers or polling;
  - swipe thresholds and timings, the ref guards and the save queue.
- A logo, wordmark, favicon, app icon or social-share (OG) image (D9).
- A manual light/dark toggle.
- New screens, onboarding, or a "how it works" section, and any new landing-page content (D10).
- New design-system components beyond `PickTile` and `TextField` (D14).
- Editing `reference/`. The snapshot refresh is the main session's design-system work (D8).
- Visual-regression or browser-automation tooling. Adding Playwright or similar would need the user's OK.
- Loading the reference `bundle.css` / `bundle.js`, React from a CDN, or Google Fonts at runtime.
- Animation beyond what the design system specifies (no confetti, no page transitions).

**Later**
- A logo and favicon, once one exists ("logo moment" in the brand book).
- The live "It's a match!" reveal (a CLAUDE.md later candidate). This is where the brand book's "match reveal" in `display` type and the gradient would go (D11).
- Skipping the spring-back under reduced motion, and showing the stamp during a button or arrow-key swipe, if wanted later. These are visual only (D12 keeps the app's behaviour for now).

## User stories
- As either person, I want the buttons, cards and text to be easy to read on my phone, in bright light or in dark mode, so that I can swipe quickly.
- As either person, I want "no" to look as calm as "yes", so that passing on the other person's likely picks doesn't feel like a rejection.
- As a keyboard or screen-reader user, I want to see where I am and reach every control, so that I can use the app without touch.

## Decisions
The user made these before this spec was written. They are not reopened here.
- **D1 Brand:** a hot pink → tangerine gradient, from `brand` oklch(58% 0.24 4) to `brand-end` oklch(59% 0.2 36), with white (`on-brand`) text.
- **D2 Pass and Like:** Pass is neutral grey (`pass`), not red. Like is green (`like`, deeper than emerald-500).
- **D3 Font:** Bricolage Grotesque, loaded with `next/font/google`: self-hosted at build, with no runtime request to Google and no new npm package.
- **D4 Surfaces and theme:** warm surfaces (`surface` #fffaf7 light, #14100e dark) and a full dark theme that follows `prefers-color-scheme`.
- **D5 Swipe mechanics:** these stay exactly as in `swipe-deck.tsx`:
  - the 100px threshold, and the flick rule (faster than 0.5px/ms and more than 30px);
  - the 600px, 220ms ease-out fly;
  - rotation of dx/20 degrees, and the next card at 95% scale and 80% opacity;
  - the ref guards and the save queue with its backoff.

  The YES/NOPE stamps become stickers on `surface-raised`, so they read on any card art.
- **D6 Reference, not dependency:** the design-system components are a reference to port into the app's conventions. Copy, behaviour, Server Actions, data and the database don't change.

The user's answers to the first draft's open questions (2026-11-12):
- **D7 Pick tiles (Q1, option b):**
  - An unselected tile is `surface-sunken`.
  - A selected tile is `surface-raised` with a 2px `ink` ring and a ✓ mark.
  - Tiles never use the brand gradient, which is reserved for Continue.
  - The ring is `ink`, not `brand`, so selection can't be mistaken for the 3px `brand` keyboard focus ring.
  - The six tile emoji are kept as tile art, like card art. `PickTile` records this as an exception to the one-emoji-per-screen rule.
- **D8 Order of work (Q2, option a):**
  - `PickTile` and `TextField` were designed in the design-system artifact first. The snapshot now contains `components/PickTile.md` and `components/TextField.md`, refreshed 2026-11-12.
  - This feature's build doesn't edit `reference/`. Future refreshes are the main session's design-system work.
- **D9 Wordmark (Q3, option a):** no wordmark or logo. The landing hero stays "Can't decide what to do?" in `display`, with "Swipe it out." as the subtitle.
- **D10 Landing page (Q4, option a):** restyle only (🎲, heading, subtitle, Start). No new content.
- **D11 Results headings (Q5, option a):** "You both said yes to:" and "No perfect match this time." use `title` size. `display` type and the "match reveal" gradient are reserved for a future live "It's a match!".
- **D12 Reference deck differences (Q6, option a):** the app's deck behaviour is kept on all three points where the reference implementation differs:
  - under reduced motion, the spring-back still animates;
  - the YES/NOPE stamp shows only while dragging, not during a button or arrow-key fly-away;
  - the top card can't take focus.

  The refreshed snapshot's brand book (reduced-motion line) and reference deck now match this.
- **D13 Emoji (Q7, option a):** every screen keeps its current leading emoji:
  - 🎲 landing and join, 💌 share, ✨ picks, ⏳ both waiting screens;
  - 🎉 matches, 🤏 near miss;
  - 🔍 not found, ⌛ expired, 👯 full.

  "All done! 🎉" stays as it is.
- **D14 Uncovered states (Q8, option a):** states with no design-system component use existing tokens and components, and no new design-system components are added:
  - "Retry" and "Try again" become full-width secondary buttons, at least 48px tall;
  - "Loading…", "Saving…", "Wrapping up…" and the "Pick N more" hint use `body` or `body-sm` in `ink-muted`;
  - inline errors use `body-sm` in `danger`.

## Requirements

### Source of truth
- **R1** The app's look must follow the "Swipe it out" design system as committed in `.claude/features/design-system/reference/`: `brand-book.md`, `tokens.json` and `components/*.md`. **Assumption A1:** if the committed snapshot and the live claude.ai artifact disagree, the build follows the committed snapshot. Any change to the design system reaches the app through a refreshed snapshot, committed in the PR that uses it.
- **R2** Every colour and shadow on every screen must come from a design-system token. The app must define every colour and shadow token with the snapshot's light and dark values (aliases such as `pass` = `ink-muted` resolved). Screens must not use:
  - Tailwind's named palette (pink, orange, rose, red, emerald, zinc and so on);
  - hex, rgb or oklch literals in components;
  - plain white or black, except `on-brand`;
  - text faded with opacity.

  Type styles, spacing, radii and sizes follow the snapshot's scales.
- **R3** The picks screen must follow the snapshot's `PickTile` guidelines for the category tiles and `TextField` for the free-text box (D7, D8). In particular:
  - **Unselected tile:** `surface-sunken`, flat, with no border.
  - **Selected tile:** `surface-raised` with a 2px `ink` ring and a ✓ badge (an `ink` disc with a `surface` tick) in the top-right corner. Selection reads three ways (surface, ring and ✓), never by colour alone.
  - **No gradient on tiles.** Continue stays the screen's only gradient.
  - **Tile layout:** each tile keeps its emoji as tile art. The label is in `row-title`. The tile is at least 88px tall and `radius-md`, and shrinks to 0.95 when pressed. Tiles sit in a grid `space-3` apart: two columns on phones, three from 640px.
  - **Text box:** `surface-raised` with a 2px `line-strong` border and `radius-md`, text in `body` and `ink`, and the placeholder in `ink-muted`. On focus the border turns `ink` and the 3px `focus` ring appears.
  - **Labels:** "Anything specific? (optional)" is set in `row-title` above the box. The helper line is `body-sm` in `ink-muted` below it.
  - **Errors:** the submission error stays below the form, in `danger`, with `role="alert"`.
  - **Unchanged picks behaviour:** the tile group's `aria-label`, each tile's `aria-pressed`, the `aria-describedby` link between box and helper line, and the controlled value (text survives a failed submit). `picks-form.tsx` keeps owning every string, as both components require.

  The ✓ is decorative and hidden from screen readers; `aria-pressed` carries the selection for them.

### Theme and font
- **R4** Theme:
  - In light mode the page background is `surface`.
  - In dark mode every screen uses the dark token values. That includes the `Loading…` fallback, the area revealed by overscroll or rubber-banding, and the first paint before hydration. No light-theme surface or text shows anywhere.
  - The theme follows the device setting and switches without a reload when that setting changes.
  - Native controls (the text box, its placeholder and caret, and scrollbars) follow the active theme.
- **R5** Font:
  - All text renders in Bricolage Grotesque, with the snapshot's fallback stack.
  - The font files are served from the app's own origin.
  - No other web font is loaded, so Geist and Geist Mono are removed.
  - The browser makes no request to Google or any other third-party origin for fonts, stylesheets or scripts.
  - The reference `bundle.css`, `bundle.js` and their Google Fonts `@import` are not shipped or loaded.

### Screens and components
- **R6** Buttons follow the design system's `Button` guidelines.
  - At most one primary (gradient) button shows on any screen at a time.
  - Each existing button keeps its role. Primary: Start, Join, Pick what you're into, Continue, Swipe again, and Start a new one on the not-found, expired and full screens. Secondary: Copy link, Share, Start a new one on the matches screen, Try again and Retry.
  - Pending labels ("Starting…", "Picking your cards…") stay as they are.
- **R7** The activity card, deck, stamps and Pass/Like buttons follow `ActivityCard`, `SwipeDeck` and `ActionButton`.
  - The YES stamp and the Like button are drawn in `like`. The NOPE stamp and the Pass button are drawn in `pass`.
  - Both stamps sit on a `surface-raised` sticker, so they read on all six category arts in both themes.
  - Nothing on the swipe screen is red or rose.
  - A card with an unknown category shows the design system's neutral art fallback.
- **R8** Swipe behaviour must not change.
  - The values in D5 stay as they are, and so do the arrow keys and the instant advance under reduced motion.
  - The save retry backoff of 500, 1000 and 2000 ms stays.
  - One card can never be recorded twice.
  - Where the reference implementation differs, the app's behaviour is kept (D12). Under reduced motion the spring-back still animates. The stamps show only while dragging. The top card can't take focus.
- **R9** Result rows follow `ResultRow`. Matches and near-misses look identical row by row. No row shows any colour, icon, order or other mark that hints at which person liked it.
- **R10** The share link and its buttons follow `LinkBox`. The "Copied!" text for 2 seconds and the copy-failure message stay as they are.
- **R11** Every screen's heading follows `ScreenHeader`:
  - at most one leading emoji: each screen keeps its current one (D13);
  - `title` type for the heading, including both results headings (D11);
  - an optional subtitle in `body` and `ink-muted`.

  `display` type appears only on the landing hero, "Can't decide what to do?". There is no wordmark (D9).
- **R12** Layout:
  - Every screen is one centred column, at most `size-column` (384px) wide, with the snapshot's gutter and top and bottom padding.
  - At a 375 × 667 viewport, the swipe screen shows the counter, the whole top card and both the Pass and Like buttons without scrolling.
  - At 320px wide, no screen scrolls horizontally.
- **R13** Accessibility:
  - Every text and background pair passes 4.5:1 in both themes. The exception is `like`, which is used only at its specified icon or 24px+ bold size and must pass 3:1 there.
  - Every focusable element shows a 3px solid `focus` ring with a 2px offset when focused from the keyboard.
  - Every tap target is at least 48px tall and wide. The Pass and Like buttons are 64px.
  - Colour is never the only signal of a state. That covers the selected pick tile, which has a ✓ mark (D7), and the YES/NOPE stamps, which carry words. A selected tile and a keyboard-focused tile must look different from each other.
- **R14** Every error message is set in `danger`, with its current words. That covers:
  - the error under Start or Swipe again;
  - the picks submission error;
  - "Couldn't save your last swipe";
  - "Couldn't copy; select the link instead.";
  - "Couldn't finish up".

### Unchanged behaviour and housekeeping
- **R15** Everything except the look stays as it is.
  - **Unchanged:** user-visible copy, aria-labels, emoji (D13), routes, Server Actions, data, the database, response headers, polling, and the `data-view` / `data-testid` attributes.
  - **Existing tests:** every existing Vitest test passes with its assertions unchanged. That includes `picks-copy.test.ts`, which reads the source of `picks-form.tsx` and `picks.tsx`.
  - **Still holding:** preferences AT35 and AT36, and core-loop AT9.
- **R16** The feature adds no npm dependency, environment variable or hosted service.
- **R17** The build PR updates CLAUDE.md with:
  - where the design-system snapshot lives, and the rule that it is the visual source of truth (R1, A1);
  - the rule to use tokens only (R2);
  - the font: Bricolage Grotesque via `next/font/google`, with Geist removed;
  - the fact that the theme follows the system setting, with no toggle.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| None new | n/a | n/a | n/a |

The feature collects, stores and shows no new data. Font files are static assets built into the app and served from its own origin. The device's colour-scheme and reduced-motion preferences are read only by CSS and the existing `matchMedia` call in the browser. They are never sent to the server.

## Privacy & safety review
1. **No personal data:** complies. Nothing new is collected, and no form field is added or changed.
2. **Nobody sees the other person's individual swipes:** complies (R9). The restyle adds no per-person mark to result rows, and the near-miss line "One of you liked each of these." stays. The deck and stamps show only your own swipe.
3. **Results only after both finish:** unaffected. The views and `resolveView` are unchanged (R15).
4. **Unguessable links, exactly 2 people:** unaffected.
5. **Short retention:** unaffected. No new data, and the preferences exception to OpenAI is unchanged.
6. **Server-only data access:** unaffected. The browser still never talks to Supabase.
7. **Third-party requests (no principle covers this yet):**
   - **The font.** `next/font/google` downloads the font from Google at build time, on Vercel or CI, never from the visitor's browser. Each visitor then fetches it from our origin, so Google never sees the visitor's IP address or the page they're on (R5, AT3, AT10). The build already downloads Geist this way, so this adds no new build-time network dependency.
   - **The reference bundle.** The reference `bundle.css` `@import`s Google Fonts at runtime, and the reference README loads React from outside the app. Copying either would leak each visitor's IP to Google or a CDN. R5 forbids both.

Abuse scenarios considered:
- **Inferring the other person's swipes from styling.** A restyle that, say, tinted near-miss rows or ordered them differently would hint at who liked what. R9 and AT15 rule this out.
- **Weakening the picks reassurance.** Moving the text box into a new `TextField` could drop or reword the line "The other person never sees what you type." R15 keeps the existing source-reading test, so the line must stay exactly once.
- **Hidden text in dark mode.** Text that disappears in one theme, such as an error in `danger`, could hide a failure from the person. R13, R14, AT8 and AT14 cover both themes.
- **Tracking by a third party.** A runtime font or CDN request would expose visitors' IPs and visit times. R5, AT3 and AT10 rule this out.
- No new way to identify, locate or contact anyone is introduced. The feature changes only presentation.

## Acceptance tests
Automated tests (AT1–AT7) use only existing tooling: Vitest, `npm run build` and git. The rest are manual checks listed in the PR for the user to verify locally. Cloud sessions can't show the UI.

### Automated
- **AT1** (R2, R4) Token parity test, in Vitest.
  - **Given** `reference/tokens.json`, **When** the test resolves each colour and shadow token (including `{alias}` values) for light and dark, **Then** the app's stylesheet defines that token with the light value by default and the dark value inside its `prefers-color-scheme: dark` rule.
  - **And** a token missing from the app, or with a different value, fails the test.
- **AT2** (R2, R5) Source scan, in Vitest. **Given** every `.ts`, `.tsx` and `.css` file under `src/app/`, **Then** none contains:
  - a Tailwind named-palette colour utility. Match it as a whole class, for example `(bg|text|border|ring|from|via|to|fill|stroke|outline|shadow|divide|placeholder|caret|accent)-(pink|orange|rose|red|emerald|green|zinc|slate|gray|neutral|stone|amber|lime|sky|teal|indigo|violet|fuchsia)-\d+`, so words like `centered-` don't match;
  - `text-white`, `bg-white`, `bg-black` or `foreground/`;
  - a hex colour literal outside the token definitions;
  - `Arial`, `Geist`, `fonts.googleapis.com` or `fonts.gstatic.com`.
- **AT3** (R5) Build-output check. **Given** a completed `npm run build`, **Then**:
  - nothing that is served contains `fonts.googleapis.com` or `fonts.gstatic.com`. That means `.next/static/` plus the prerendered HTML and RSC output. Excluded: `.next/cache/`, `*.map` files and the `next/font` build-time loader in server chunks, which may name Google's URLs without serving anything from them;
  - every `@font-face` `src` in the built CSS points to `/_next/static/media/`;
  - the built CSS has no Geist family (`next/font` hashes file names, so this checks `@font-face` rules rather than file names). The automatic metric-adjusted fallback face that `next/font` generates from the local `Arial` is expected and allowed;
  - nothing under `src/` imports or copies the reference `bundle.css` or `bundle.js`, and no `sio-` class names appear in `src/`.
- **AT4** (R8) Swipe constants. **Given** the swipe deck's source after the change, **Then** the threshold is still 100px, the flick rule is still more than 0.5px/ms and more than 30px, the fly-away is still 600px in 220ms ease-out, rotation is still dx/20, and the save backoff is still 500, 1000 and 2000 ms. These may be one test that reads the values, or a reviewer's diff check that the lines are unchanged.
- **AT5** (R15) **Given** the branch, **When** `npm test` runs, **Then** every test passes. `git diff main -- 'src/**/*.test.ts'` shows only added test files, and no existing test file is modified.
- **AT6** (R15) **Given** `git diff --stat main`, **Then** it touches none of the following:
  - anything under `src/lib/`, `supabase/`, `scripts/` or `.github/`;
  - any `actions.ts`;
  - `src/lib/session-view.ts`;
  - the `headers()` block in `next.config.ts`.
- **AT7** (R16) **Given** `git diff main -- package.json package-lock.json .env.example`, **Then** it is empty.

### Manual: every screen, both themes, two sizes
- **AT8** (R1, R2, R4, R6, R7, R9–R12, R14) For each state below, in light and dark at 375 × 667 and at 1280 × 800:
  - **Then:**
    - the page is `surface`, cards are `surface-raised` with a 1px `line` ring, and rows and the link box are `surface-sunken`;
    - text is only `ink` or `ink-muted`, and errors are `danger`;
    - there is at most one gradient button, and at most one leading emoji;
    - the column is centred and at most 384px wide, nothing overlaps or clips, and there is no horizontal scroll;
    - the copy is identical to `main`.
  - **How to trigger the errors.** The start error ("Something went wrong. Try again?") and the picks submission error come from the server. Trigger them by stopping local Supabase (`npx supabase stop`) before tapping the button, not by going offline. Offline makes the Server Action request itself fail, which goes to the error boundary instead of showing the inline error. Going offline does work for "Couldn't save your last swipe" and "Couldn't finish up".
  - **The states:**
    1. Landing; landing with the start error shown.
    2. Join.
    3. Share, before and after "Copy link" ("Copied!"); with copying failed (deny clipboard permission).
    4. Picks: nothing selected ("Pick 3 more"), 3 selected, all 6, with text typed, pending ("Picking your cards…"), and with the submission error.
    5. Waiting for picks: guest not joined (with share controls), and guest joined.
    6. Swipe: first card, last card; "Saving…"; "All done!"; save failed with Retry (go offline mid-deck).
    7. Finish-swiping repair: "Wrapping up…", and "Couldn't finish up" with Try again.
    8. Waiting: guest not joined (with share controls), and guest joined.
    9. Results: matches; near-misses; zero overlap ("Fresh deck?").
    10. Not found, expired, full.
    11. The `Loading…` fallback (throttle the network so it shows).
    12. A legacy 25-card session, swiping through all six categories.
- **AT9** (R4) **Given** a session open in light mode, **When** the OS switches to dark, **Then** the screen turns dark without a reload. **Given** dark mode:
  - **When** a page loads on a throttled connection, **Then** there's no white flash before content.
  - **When** the page is overscrolled at the top and bottom on a phone, **Then** the revealed area is dark.
  - **Then** the picks text box shows a dark background with a readable caret and placeholder.

### Manual: font and requests
- **AT10** (R5)
  - **Given** a production build (`npm run build && npm run start`, or the Vercel preview) with the browser cache disabled, **When** the landing page and a full session are loaded, **Then** the network panel shows requests only to the app's own origin, and font files come from `/_next/static/media/`.
  - **Then** DevTools' "Rendered fonts" for the heading, body text, a button and the text box is Bricolage Grotesque, not Arial or Geist.

### Manual: swipe deck
- **AT11** (R7, R8)
  - **Drag:**
    - **Given** a card, **When** it's dragged 90px and released, **Then** it springs back.
    - **When** it's dragged 110px, **Then** the YES (right) or NOPE (left) sticker is fully opaque and readable on all six category arts in both themes, and the card flies off.
    - **When** it's flicked fast over about 40px, **Then** it commits.
  - **Buttons and keys:** the Pass ✕ is neutral grey and the Like ♥ is green, and both commit. The left and right arrow keys commit. The next card shows at 95% scale and 80% opacity.
  - **Rapid input:** **When** Like is double-tapped quickly, **Then** the counter advances by exactly one, and a reload shows the expected next card.
- **AT12** (R8) **Given** reduced motion is on in the OS, **When** a card is committed by drag, button or key, **Then** the next card appears instantly with no fly-away. A drag released under the threshold still springs back with its animation, and no stamp shows during a button or arrow-key swipe, both as on `main` (D12).

### Manual: accessibility
- **AT13** (R13)
  - **Given** only a keyboard, **When** tabbing through every screen in AT8, **Then** every focusable element shows the 3px `focus` ring with a 2px offset, visible on `surface` and around gradient buttons in both themes.
  - **Then** DevTools shows every button, link and tile at least 48px tall and wide, and the Pass and Like buttons at 64px.
- **AT14** (R13, R14) **Given** DevTools' contrast checker, in both themes, **Then** each of these passes 4.5:1:
  - the primary button label at both gradient ends;
  - `ink-muted` on `surface-sunken`;
  - `danger` on `surface`;
  - the subtitle and helper text on `surface`.

  The YES stamp's `like` on `surface-raised` passes 3:1.

### Manual: privacy and picks
- **AT15** (R9) **Given** results where person A liked {1,2} and B liked {3}, with no matches, **Then** the near-miss rows for 1, 2 and 3 look identical apart from their activity content, in deck order, with no per-person marks. The same holds for match rows.
- **AT16** (R3, R13, R15) Picks screen, in light and dark, at 375px and at 1280px wide.
  - **Given** some tiles are selected, **Then** (D7):
    - unselected tiles are `surface-sunken` with no border;
    - selected tiles are `surface-raised` with a 2px `ink` ring and the ✓ badge (`ink` disc, `surface` tick) top-right;
    - every tile shows its emoji top-left, and its label in `row-title`;
    - each tile is at least 88px tall;
    - the grid is two columns at 375px and three at 1280px;
    - no tile uses the brand gradient, and Continue is the only gradient on the screen.
  - **Given** a selected tile and a keyboard-focused unselected tile side by side, **Then** they are clearly different: the 3px focus ring versus the 2px `ink` ring plus ✓.
  - **Given** the text box, **Then**:
    - it is `surface-raised` with a 2px `line-strong` border, and its placeholder is `ink-muted`;
    - when focused, the border turns `ink` and the 3px `focus` ring shows;
    - the label is above the box and the helper line below it.
  - **Given** a failed submission, **Then** the error shows below the form in `danger`, and the typed text is still there.
  - Preferences AT36 still holds: Space or Enter toggles a tile, and a screen reader announces it as selected or not selected.
  - The box still stops at 200 characters.
  - Preferences AT35 still holds: the helper text is exactly "The other person never sees what you type.", and the box is labelled "Anything specific? (optional)".
- **AT17** (R12) **Given** a 375 × 667 viewport on the swipe screen, **Then** the counter, the whole card, and the Pass and Like buttons are visible without scrolling. **Given** a 320px-wide viewport, **Then** no screen in AT8 scrolls horizontally.
- **AT18** (R17) **Given** the build PR, **Then** CLAUDE.md names the snapshot path and the snapshot-wins rule, the tokens-only rule, Bricolage Grotesque via `next/font/google` (Geist removed), and theme-follows-system.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1 | AT8 |
| R2 | AT1, AT2, AT8 |
| R3 | AT16 |
| R4 | AT1, AT8, AT9 |
| R5 | AT2, AT3, AT10 |
| R6 | AT8 |
| R7 | AT8, AT11 |
| R8 | AT4, AT11, AT12 |
| R9 | AT8, AT15 |
| R10 | AT8 |
| R11 | AT8 |
| R12 | AT8, AT17 |
| R13 | AT13, AT14, AT16 |
| R14 | AT8, AT14 |
| R15 | AT5, AT6, AT16 |
| R16 | AT7 |
| R17 | AT18 |

## Proposed copy
None. All copy and emoji stay as they are (R15, D13). The ✓ on a selected pick tile is a visual mark, not copy (D7).

## Notes for planning (non-binding; for the senior-developer)
- **Tokens:** CSS variables in `globals.css`, exposed through Tailwind v4 `@theme`, with dark values in a `prefers-color-scheme: dark` override. `color-scheme: light dark` makes native controls follow the theme. Shadows have dark values too. `pass` is an alias of `ink-muted`.
- **Font:** load it in `layout.tsx` with `next/font/google` as a CSS variable, then delete the `body { font-family: Arial }` rule and the Geist imports. Bricolage Grotesque is variable. The type scale uses weights 400, 600, 700 and 800. The reference also uses the `opsz` axis (12–96); whether to request it is a call for the plan.
- **Keep the picks literals in place.** `picks-copy.test.ts` requires the `label: "<Label>"` literals (in order), `maxLength={MAX_TEXT_LENGTH}` and the helper sentence exactly once, all inside `picks-form.tsx`. It also bans `AI|processed|stored|thrown away` in `picks-form.tsx` and `picks.tsx`, comments included. A shared `PickTile`/`TextField` component must receive those strings from `picks-form.tsx`, not own them.
- **Share existing code.** `ui.tsx` already centralises the primary and secondary buttons. `activity-card.tsx`'s `GRADIENTS` map is reused by result rows. One art helper keyed by category serves both.
- **No browser tests in CI.** There's no Playwright in the repo, so AT1–AT3 are Vitest or file checks. AT1 can read `reference/tokens.json` directly.
- **Picks literals:** `PickTile` and `TextField` both say the caller owns every string, which fits the `picks-copy.test.ts` constraint above.

## Assumptions
- **A1:** The committed snapshot in `reference/` wins over the live artifact for the build. Design changes arrive as a refreshed snapshot (R1).
- **A2:** There is no manual theme toggle. The system setting decides (D4).
- A3–A7 became decisions D11, D12, D13, D14, and D9 with D10.
- **A8:** Desktop shows the same centred column as phones. There's no desktop-specific layout.

## Open questions
None open. All eight questions from the first draft were resolved on 2026-11-12 (D7–D14).

## History
- 2026-11-12 draft written
- 2026-11-12 revised with the user's answers (all eight recommendations accepted; status stays `draft`):
  - new decisions D7–D14: pick tiles (`surface-raised`, 2px `ink` ring, ✓, no gradient, emoji kept as tile art), design system first with only the picks screen waiting, no wordmark, landing restyled only, results headings stay `title`, the app's deck behaviour kept on all three reference differences, all emoji kept, uncovered states styled with existing tokens;
  - R3, R8, R11, R13 and R15 now name these decisions, and R13 adds that a selected tile must look different from a focused one;
  - AT12 and AT16 made specific (spring-back and stamps as on `main`; tile surfaces, ring, ✓, no gradient, focus versus selection);
  - out of scope now lists the wordmark, new landing content, other new design-system components and edits to `reference/`;
  - assumptions A3–A7 became decisions; open questions removed, none remain.
- 2026-11-12 revised for the refreshed snapshot (status stays `draft`). The snapshot now has `PickTile` and `TextField` and a deck that matches D12. Removed the "blocked until the snapshot" wording and the snapshot-vs-D12 caveat. R3 and AT16 now follow `PickTile.md` and `TextField.md` (✓ badge, 88px tiles, grid, text-box border and focus, error placement). Scope now lists ten components.
- 2026-11-12 approved by the user.
