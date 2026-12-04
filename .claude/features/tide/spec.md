# Tide: port the app to the Tide design system

Status: building <!-- draft → approved (user only) → building → shipped -->
Slug: tide
Build order: new (after group-profiles PR 1)
Depends on:
- The Tide snapshot in `.claude/features/design-system/reference/`, committed in 16668cc on `feat/tide` (taken 2026-12-03). `design-tokens.test.ts` has failed on this branch since that commit, and this feature makes it pass again.
- The shipped "Swipe it out" restyle (design-system; spec in git history at `73d969a^:.claude/features/design-system/spec.md`). This feature replaces its look and keeps its rules: tokens only, the snapshot wins, nothing loaded from a third party.
- Every screen built since then: live-match (the pop-up), plan-setup (setup flow, group progress, summary line), area-autocomplete (combobox), real-places (place cards and rows), planner and plan-swap ("Your plan"), accounts, my-plans, bottom-nav, My interests and group-profiles (Friends & groups).

## Summary
The owner chose Tide on 2026-12-03 as the new look of Swipe it out. The product name stays the same. This feature ports every screen to it:
- cool blue-grey surfaces, a solid cobalt primary button, and the cobalt-to-coral gradient only on the Tide mark (landing and the match reveal);
- floating glass for the bottom nav and the Pass and Like buttons;
- Figtree instead of Bricolage Grotesque;
- larger radii, and spring motion built from new duration and easing tokens.

It's a restyle only. Copy, product rules, swipe thresholds, data and Google's attribution don't change, and nothing new is loaded from a third party.

## Problem & users
Roles (CLAUDE.md): **creator**, **guest**, **visitor** and **account holder**. Each sees restyled screens, and none gets a new capability.

What goes wrong today:
- The committed snapshot is Tide, but `globals.css`, the font and every component still follow "Swipe it out". The token parity test fails on `feat/tide`, so CI is red on any PR from this branch until the port lands.
- The landing page and the results screen lead with 🎲 and 🎉, where Tide uses the Tide mark.
- The primary button is a pink-to-tangerine gradient. Tide makes it solid cobalt and keeps the gradient for the mark only.
- The bottom nav is a full-width bar with a top border. Tide makes it a floating glass capsule.
- Motion uses Tailwind's default `duration-120 ease-out`. Tide needs named durations and a spring curve.

## Decisions (the owner's constraints, not reopened here)
- **D1 Tide replaces "Swipe it out"** as the design system (chosen 2026-12-03). The product is still called Swipe it out.
- **D2 Restyle only.** Every product rule in CLAUDE.md is unchanged:
  - like and pass keep their meaning, and pass is never red;
  - nobody sees anyone else's swipes, results show only matches, and near misses show only when there's no match;
  - every existing copy string stays;
  - the swipe thresholds stay: 100px, faster than 0.5px/ms over more than 30px, and a 600px fly-off. The fly-away duration goes from 220ms to 260ms (`dur-fly`).
- **D3 Google's rules aren't style.** The Maps logo, the `attribution` colour, the photo credit and the Sign in with Google button follow Google's guidelines exactly. Files in `public/google*` stay byte-identical to `reference/assets/`.
- **D4 Tokens only, and accessible.**
  - Every text pair passes 4.5:1 in both themes, and dark mode follows the system.
  - The 3px focus ring stays, and tap targets are at least 48px.
  - `prefers-reduced-motion` and `prefers-reduced-transparency` are respected.
- **D5 Figtree** replaces Bricolage Grotesque, self-hosted through `next/font/google`. No runtime font or script from a third party, and no new npm dependency.

The owner's answers to the first draft's open questions (2026-12-04), each the recommended option:
- **D6 One PR (Q1).** The port ships as one PR from `feat/tide`, built as ordered tasks with one commit each and reviewed commit by commit (*PR split*).
- **D7 The pop-up is led by the small Tide mark (Q2).** The live-match pop-up shows the mark at 88px, still (no morph, no reveal), in place of 🎉. This amends live-match R7. The still small mark is a third mark state the snapshot doesn't draw (`ScreenHeader.md` has only the morphing landing mark and the revealing match mark). It's recorded here as a deviation from the snapshot (R15, R46).
- **D8 The pop-up fades and scales in over `dur-instant` (Q3).** The entrance is 120ms on `ease-out`, with no animation under reduced motion. Closing is also no longer than 200ms. That stays within live-match R10 and AT16, which are unchanged (R46).
- **D9 Every other screen keeps its lead emoji (Q4).** Only the landing 🎲 and the results 🎉 become the mark (and the pop-up's 🎉, D7). These stay: join 🎲, share 💌, picks ✨, waiting ⏳, done ✅, not found 🔍, expired ⌛, full 👯 and no match 🤏 (R45).
- **D10 Friends' Edit and Delete stay underlined text buttons (Q5).** They are 48px tall, in `ink-muted`. This is the one exception to the rule that only links are underlined (R49).
- **D11 The area dropdown is flat (Q6).** It's solid `surface-raised` with `radius-md`, a 1.5px `line-strong` ring and no shadow (R44).

The owner's decisions while reviewing the plan (2026-12-04). The spec stays approved:
- **D12 The landing shell test follows the bottom button group.** The screens' buttons move into a bottom button group (`ScreenActions`) on the landing page, the dead ends and results. In `src/app/shell/landing-shell.test.ts`, the one regex `</Button>\s*{after}\s*</>` becomes `</Button>\s*{after}\s*</ScreenActions>`. The intent is unchanged: My Plans stays right under Start, inside that group (*Tests that must change*).
- **D13 Two exceptions to R11's one-primary rule.** Today's button roles stay, and two states may show more than one primary Button:
  - on Friends & groups, "Plan for friends" stays primary while a profile editor's "Save" is open;
  - on My Plans, more than one row's "Open here" confirmation can be open at once, each with its primary "Open here".

  Every other screen and state keeps at most one (R11, AT13).
- **D14 An exception to R18's 48 × 48 rule.** Inline text links inside Google's parts are exempt: "Open in Google Maps", "Photo: <name>" and "View photo" on place cards and place rows. They keep the height of their text line, consistent with R33 (Google's parts are kept exactly). Every other tappable thing stays at least 48 × 48 (R18, AT19).
- **D15 AT10 and AT11 are command checks.** AT10 (no Google font requested by the build output) and AT11 (diff scope) are checked by exact shell commands, run before the PR, with their results recorded and ticked in the PR checklist. They aren't Vitest tests, because automating them would mean editing `package.json`, `scripts/` or `.github/`, which AT11 itself forbids (*Acceptance tests*, *Command checks*).

## Scope
**In scope**
- The token port to `globals.css`: colour, shadow, type, radius, spacing, size, blur, duration and easing.
- The font swap.
- Porting the snapshot's nineteen components to their files under `src/app/`, and its four screens: landing, swipe, results and no-match.
- Bringing every other screen to Tide with tokens and the ported components: the setup flow, the session views, the live-match pop-up, "Your plan", the area combobox, and the account screens.
- The Tide mark on the landing page and the match reveal.
- The automated checks that pin the old look (*Tests that must change*), and a CLAUDE.md update in the build PR.

**Out of scope** (this feature)
- Any change to copy, aria-labels, `data-view` / `data-testid` attributes, routes, Server Actions, data, the database, response headers, polling, analytics or logging.
- Any change to swipe physics beyond D2's fly-away duration. The ref guards, the save queue and its backoff (500, 1000 and 2000 ms), the arrow keys, and the top card not taking focus all stay.
- A logo, wordmark, favicon, app icon or social image. The brand book says the Tide mark is not a logo.
- A manual theme toggle.
- New screens or content, confetti, sound, haptics, page transitions, or any motion the snapshot doesn't describe.
- New design-system components. If a screen needs one, that goes through a refreshed snapshot first.
- Editing `reference/`.
- Browser-automation or visual-regression tooling. Adding it would need the owner's OK.

**Later**
- A favicon or app icon based on the mark, if the owner wants one.
- A compact secondary control for in-row actions such as Friends' Edit and Delete, through a snapshot refresh, if the owner later wants to remove the D10 exception.
- Adding the still small mark to the snapshot (`ScreenHeader.md`), so D7 stops being a deviation.

## User stories
- As anyone in a session, I want the card and the one thing to tap to stand out, so that I can decide fast with one thumb.
- As someone saying no, I want Pass to look as calm as Like, so that passing never feels like a rejection.
- As someone who gets a match, I want that one moment to feel warm, so that the result feels like a small win.
- As someone who turns on reduced motion or reduced transparency, I want no swooping and no see-through chrome, so that the app stays comfortable to use.

## Requirements

### Source of truth
- **R1** The app's look must follow the committed Tide snapshot: `brand-book.md`, `tokens.json` and `components/*.md`. If the snapshot and the live claude.ai artifact disagree, the snapshot wins. `bundle.css`, `bundle.js`, `index.d.ts` and `tokens.css` are a reference only. They are never imported, copied as files, or loaded at runtime.

### Tokens
- **R2 Colour.**
  - The app must define all 33 colour tokens with the snapshot's light and dark values, with aliases resolved (`pass` = `ink-muted`; `focus` = `brand` in light).
  - No colour token from the previous system that Tide doesn't define may remain.
  - Every colour on every screen comes from a token. There are no palette classes, no hex, rgb or oklch literals outside token definitions, no plain white or black except `on-brand`, and no text faded with opacity.
  - Two-token blends, which the category art and the mark's glow need, are allowed only when every colour in them is a token (**Assumption A6**).
- **R3 Shadow.** The app must define `shadow-card`, `shadow-float` and `shadow-button` with their light and dark values. Each is used only in its role:
  - `shadow-card` on the deck's cards (activity and place) and the live-match sheet;
  - `shadow-float` only on glass (the bottom nav capsule and the Pass and Like buttons);
  - `shadow-button` only on the primary button.

  Rows, wells, fields and every other element have no shadow.
- **R4 Type.**
  - The app must define the nine type styles (`display`, `title`, `card-title`, `stamp`, `body`, `body-sm`, `row-title`, `button`, `caption`) with the snapshot's size, line height, weight and letter spacing. `title` is weight 750, and `button` is 18px.
  - The `display` token keeps its snapshot value of 42px / 44px, so the parity check is exact.
  - The hero header renders `display` fluid, at `clamp(36px, 11vw, 48px)` with line height 1.05, as the snapshot's usage note says (**Assumption A5**).
  - Headings use `text-wrap: balance`.
- **R5 Radius.**
  - The app must define `radius-tile` (18px), `radius-md` (24px), `radius-card` (32px) and `radius-pill`.
  - `radius-sm` is removed, and nothing uses it. The YES and NOPE stamps become pills.
  - Tailwind's default radius scale produces no CSS. Nothing on screen is square-cornered.
- **R6 Spacing.**
  - Every margin, padding, gap and inset on every screen must be one of the snapshot's 11 steps: 4, 8, 12, 16, 20, 24, 28, 32, 40, 48 or 64px.
  - The only exceptions are Google's fixed values: the Maps logo's 10px and 5px clear space (and its 10px pull to the left), and the Google button's 12px edge and 10px gap.
- **R7 Size.**
  - The app must define `size-tap` (48px), `size-button` (58px), `size-action` (68px), `size-column` (400px) and `size-deck` (500px).
  - The deck is at most `size-deck` tall and at most 60vh.
- **R8 Blur, duration and easing.**
  - The app must define these tokens with the snapshot's values:
    - `blur-glass` (20px, used with saturate 1.6);
    - `dur-instant` (120ms), `dur-press` (280ms), `dur-fly` (260ms), `dur-settle` (560ms), `dur-reveal` (720ms) and `dur-morph` (9000ms);
    - `ease-out`, `ease-spring` and `ease-in-out`.
  - Every transition and animation in the app uses these tokens. The one exception is the brand book's reduced-motion spring-back: 200ms on `ease-out`.
  - Tailwind's built-in duration scale isn't used.
  - Any easing name the app uses (`ease-out`, `ease-in-out`) resolves to Tide's curve, never to Tailwind's default curve of the same name.
- **R9 Theme.**
  - Light values apply by default, and dark values apply under `prefers-color-scheme: dark`, switching without a reload. There is no toggle.
  - The first paint, the area revealed by overscroll, the `Loading…` fallback and native controls (fields, selects, caret, scrollbars) all follow the active theme. No light surface flashes in dark mode.
- **R10 Font.**
  - All text renders in Figtree, loaded as the variable font (weights 300 to 900, so 750 renders), with the fallback stack `ui-rounded, system-ui, sans-serif`.
  - Font files are served from the app's own origin.
  - Bricolage Grotesque, and the `opsz` axis setting it needed, are removed.
  - No other web font loads. The browser makes no request to Google or any other third-party origin for fonts, stylesheets or scripts.

### Brand rules
- **R11 One cobalt control.**
  - The `brand` fill appears only on the primary Button, which is solid with no gradient.
  - At most one primary Button shows on a screen at a time. The results screen with a match has none. Two states are exceptions (D13), and every button keeps its current role there:
    - Friends & groups, while a profile editor's "Save" is open: "Plan for friends" stays primary as well;
    - My Plans, while more than one row's "Open here" confirmation is open: each shows its primary "Open here".
  - The only other places `brand` appears are the focus ring and the Tide mark.
- **R12 The gradient** (`brand` to `brand-end`, 135°) appears only on the Tide mark. It never appears on buttons, behind text or as a fill on its own. `brand-end` appears nowhere else.
- **R13 Glass** (`glass` with `blur-glass`) appears only on the bottom nav capsule and the Pass and Like buttons. It's never used on cards, rows, sheets, fields, the area dropdown, or anything that holds paragraphs or Google content.
- **R14 Meaning colours.**
  - `like` draws only the Like button's ♥ and the YES stamp. `pass` draws only the Pass button's ✕ and the NOPE stamp. Nothing on the swipe screen is red.
  - `danger` is only ever text or an outline, never a fill.
  - `attribution` is used only by "Google Maps" on rows, and the `google-*` tokens only by the Google button.
- **R15 The Tide mark** is a soft blob filled with the gradient and lit by a glow at its top-left. It's decorative (hidden from screen readers) and is not a logo. It appears in exactly three places, and nowhere else:
  - the landing hero: 148px, morphing slowly over `dur-morph` on `ease-in-out`, alternating; it's the app's only ambient motion;
  - the match reveal on the results screen: 88px, playing the reveal (R40);
  - the live-match pop-up: 88px and still, with no morph and no reveal (D7, R46). This state is a deviation from the snapshot.

### Accessibility
- **R16 Contrast.**
  - Every text and background pair passes 4.5:1 in both themes, including:
    - `ink-muted` on `glass` over whatever is behind it;
    - `on-brand` on `brand`;
    - `danger` on each surface;
    - nav labels on the capsule.
  - The ♥ and YES in `like` are icon or 22px+ bold text and must pass 3:1, as the previous restyle allowed (see *Conflicts*, C2).
- **R17 Focus.** One global 3px solid `focus` ring with a 2px offset shows on every focusable element under keyboard focus. There's no per-component focus style and no `outline: none`. A selected pick tile (2px `ink` ring and ✓) and a focused tile look different.
- **R18 Tap targets.** Everything tappable is at least 48 × 48px. Buttons, including the Google button, are 58px tall, and the Pass and Like buttons are 68px round.
  - The one exception (D14) is the inline text links inside Google's parts: "Open in Google Maps", "Photo: <name>" and "View photo" on place cards and place rows. They keep the height of their text line, as R33 keeps Google's parts exactly.
- **R19 Reduced motion.** With `prefers-reduced-motion: reduce`:
  - **Deck:** there is no fly-away, lift or next-card growth. Cards advance instantly, and the next card shows at full size and full opacity. A card released short of the threshold still eases back to centre over 200ms on `ease-out`.
  - **Mark:** the landing mark is still, and the match reveal doesn't play.
  - **Press:** no press scale on buttons, tiles, action buttons, the Google button or nav tabs.
  - **Pop-up:** the live-match pop-up appears and disappears with no animation.
- **R20 Reduced transparency.** With `prefers-reduced-transparency: reduce`, every glass surface becomes solid `surface-raised` with no backdrop blur. Where a browser doesn't support the media query, glass shows as designed, and R16 still holds because `glass` is 86% opaque (**Assumption A13**).
- **R21 Disabled.** A control that is pending drops to 60% opacity and shows its pending label ("Starting…", "Saving…"). There's no spinner, and it has no press scale while disabled.

### Layout
- **R22 Column.**
  - Every screen is one centred column, at most `size-column` (400px) wide.
  - The side gutter is `space-7` (28px) and the top and bottom padding is `space-12` (48px), each plus the safe-area inset on that edge.
  - Sections are `space-6` apart, and stacked buttons and rows `space-3`.
  - At 320px wide no screen scrolls horizontally.
- **R23 Thumb-first.**
  - On every screen that has buttons, the buttons sit at the bottom of the column, full width, in one column, with `space-8` above them. The content starts at the top. **Assumption A2:** this applies to every screen, not only the four the snapshot draws.
  - When the content is taller than the screen, the buttons follow it.
  - On the four nav screens, the buttons sit above the capsule.
  - On the landing page, the hero has `space-16` above it when the viewport is at least 800px tall (**Assumption A3**).
- **R24 Swipe screen fit.** With no group progress and no round-2 note, the counter, the whole top card and both the Pass and Like buttons are visible without scrolling, for pairs and solo:
  - at 375 × 667 and at 390 × 844;
  - at 320 × 568, without the safe-area insets.

  With group progress or the round-2 note shown, the screen may scroll, as it can today.

### Components (snapshot component → app file)
- **R25 Button** (`src/app/s/[code]/views/ui.tsx`: `PrimaryButton`, `PrimaryLink`, `SecondaryButton`, `DangerButton`) follows `Button.md`.
  - **Primary:** solid `brand`, `on-brand` label and `shadow-button`.
  - **Secondary:** transparent, with a 1.5px `line-strong` ring inside and an `ink` label.
  - **Danger:** transparent, with a 2px `danger` ring and a `danger` label.
  - **Every variant:** a full-width pill, 58px tall, with the label in `button` type. Pressing scales it to 0.96 over `dur-press` on `ease-spring`.
  - Each button keeps the role it has today.
- **R26 ScreenHeader** (`ui.tsx`) follows `ScreenHeader.md`.
  - It leads with either the mark (`landing` or `match`) or at most one emoji, at 48px.
  - The title is in `title` type, or in `display` with `size="hero"` (R4).
  - The subtitle is `body` in `ink-muted`.
  - It's centred and balanced.
  - It keeps its `level` prop and has no `className` prop.
- **R27 ActivityCard, Chip and category art** (`activity-card.tsx`, `categoryArt`).
  - **Art:** two soft lights, `-from` at the top-left and `-to` at the bottom-right, over a 135° blend of the two. Unknown categories and loading art use `cat-neutral-*`.
  - **Emoji:** about 96px on cards and 30px on 56px tiles.
  - **Body:** padded `space-6`, with gaps of `space-2`.
  - **Frame:** `surface-raised`, `radius-card` and `shadow-card`. The edge comes from the shadow's inset ring, not a separate `line` ring.
  - **Chip:** `surface-sunken`, `ink`, `caption` type and a pill shape. At most one per card, never tappable, and never on a place card.
- **R28 SwipeDeck** (`swipe-deck.tsx`) follows `SwipeDeck.md`. With motion allowed:
  - **Drag:** the top card follows the finger, rotates by drag ÷ 20 degrees and lifts to 102% while held.
  - **Next card:** it waits at 95% scale and 80% opacity, and grows towards 100% and full opacity in proportion to the top card's drag, reaching full size at the 100px threshold or on commit.
  - **Spring-back:** a short drag springs back over `dur-settle` on `ease-spring`.
  - **Commit:** a committed card flies 600px off over `dur-fly` (260ms) on `ease-out`, towards the side it was swiped. The next card then settles over `dur-settle` on `ease-spring`.
  - **Counter:** "3 of 8" in `caption` and `ink-muted`, above the deck. The deck is `space-5` from the counter and from the buttons, and the buttons are `space-10` apart.
  - **Unchanged (D2, A4):** the thresholds, arrow keys, ref guards, save queue and backoff, "Saving…", "All done! 🎉", the save-failed line with Retry, the top card not taking focus, and `touch-action: none`.
- **R29 Stamps** (in `swipe-deck.tsx`).
  - YES (top-left, `like`) and NOPE (top-right, `pass`) are in `stamp` type, uppercase as written. Each sits on a `surface-raised` pill with a 3px ring in its colour, tilted 12° and inset `space-4` from the corner.
  - They fade in with a drag and reach full opacity at 100px. They follow the finger only: a button or arrow-key swipe shows none.
- **R30 ActionButton** (`action-button.tsx`).
  - 68px round, on glass with `shadow-float` (solid under R20), with the ✕ or ♥ glyph at 30px in `pass` or `like` and no coloured ring.
  - Pressing scales it to 0.90 over `dur-press` on `ease-spring`.
  - Its `aria-label` stays "Pass" or "Like".
- **R31 ResultRow and PlaceResultRow** (`results.tsx`: `ActivityRow`, `PlaceRow`).
  - **Frame:** `surface-sunken`, `radius-md`, padded `space-3`, and flat.
  - **Tile:** 56px with `radius-tile`, `space-4` from the text.
  - **Text:** the title in `row-title`, and other lines in `body-sm`.
  - **Place rows:** they keep every Google element in its current order. "Google Maps" stays on its own line, last.
  - **Never** tappable as a whole, never marked per person, and never animated.
- **R32 PlaceCard and PlacePhoto** (`place-card.tsx`, `place-photo.tsx`).
  - **Frame:** the same as R27.
  - **States:** ok, loading and couldn't-load, as today and as `PlaceCard.md` describes.
  - **Photo:** the photo box is `surface-sunken` while loading. With no photo, the kind's emoji shows on its art. Nothing is drawn over a photo.
  - **Couldn't load:** Try again is a full-width secondary Button.
- **R33 Google attribution** (`google-maps-attribution.tsx`: `GoogleMapsLogo`, `GoogleMapsText`, `PhotoCredit`, `GoogleLink`) keeps Google's rules exactly:
  - the logo is 18px tall with its clear space, theme-switched with `<picture>`, and self-hosted;
  - "Google Maps" is in `attribution` and `body-sm` at weight 400, with `translate="no"` and no wrapping;
  - "Photo: <author>" and "View photo" are links, with a 20px avatar on cards only;
  - links open in a new tab with no referrer and no opener, and are underlined.

  The only visible change is the font. The files in `public/google-maps/` and `public/google/` stay byte-identical.
- **R34 LinkBox** (`share-controls.tsx`, and the copy fallback box in `nudge-button.tsx`).
  - The link sits in a `surface-sunken` well with `radius-md`, `space-4` padding and `body-sm` text.
  - Copy link and Share are secondary Buttons. The "Copied!" swap uses `dur-instant`.
- **R35 PickTile** (`pick-tile.tsx`). It's used on the picks screen, setup choices, My interests and the profile editor.
  - **Unselected:** `surface-sunken` and flat.
  - **Selected:** `surface-raised` with a 2px `ink` ring and the ✓ badge (an `ink` disc with a `surface` tick) at the top right.
  - **Never** cobalt or the gradient.
  - **Size and art:** at least 96px tall, `radius-md`, with the emoji at 30px top-left and the label in `row-title`.
  - **Press:** scales to 0.96 on `ease-spring`.
  - The grids stay two columns on phones and three from 640px, where they are three today.
- **R36 TextField** (`text-field.tsx`: `TextField`, `TextInput`, `PasswordInput`; and the time `<select>`s in `setup/when-step.tsx`).
  - **Box:** `surface-raised` with a 1.5px `line-strong` border, text in `body` and `ink`, and the placeholder in `ink-muted`.
  - **Shape:** single-line fields and selects are pills at least 48px tall. The textarea is `radius-md` and at least 104px tall.
  - **Focus:** the border turns `ink`, plus the global ring.
  - **Unchanged:** the label above, the help line below, and the error below in `danger` with `role="alert"`. There's no show-password toggle.
- **R37 GoogleSignInButton** (`account/views/google-button.tsx`).
  - **Google's look:** colours, 1px inside stroke, the unmodified 20px G, 12px edge and 10px gap, all as Google sets them.
  - **Size and type:** a full-width pill, 58px tall (the same height as the primary "Sign in" Button), with the label in Figtree `button` type.
  - **Press:** scales to 0.96 on `ease-spring`.
  - It has no glass, gradient or shadow, and it's never disabled.
- **R38 BottomNav** (`src/app/shell/bottom-nav.tsx`, `app-nav.tsx`) follows `BottomNav.md`.
  - **Capsule:** a pill on glass with `shadow-float` (solid under R20), inset `space-3` from the sides and the bottom (plus the safe-area inset), at most `size-column` wide, with `space-2` inner padding.
  - **Tabs:** four equal tabs, each at least 54px tall. Each has a 24px icon on a 56 × 32 pill above its `caption` label.
  - **States:**
    - default: `ink-muted`;
    - current: `ink`, with the filled icon on a `surface-sunken` pill and `aria-current="page"`;
    - hover (on hover-capable pointers): `ink`;
    - pressed: the icon pill scales to 0.94 on `ease-spring`.
  - **Never** `brand`, `focus` or the gradient. No badge, count or name.
  - **Placement:** sticky at the bottom of a page at least the full viewport tall, never fixed, so it never covers the end of the page.
  - **Unchanged:** the four tabs, their order, labels and icons, `prefetch={false}`, and the screens that show it.

### Screens
- **R39 Landing** (`src/app/page.tsx`) follows `LandingScreen.md`.
  - A `ScreenHeader` with `size="hero"` and the landing mark replaces 🎲. Its title and subtitle are unchanged.
  - The column ends with the cobalt "Start" and the "My Plans" text link, then the capsule with Plans current.
  - The mark is the screen's only motion, and Start its only cobalt.
  - When setup opens, the hero (and with it the mark) is replaced by the first setup step, as today.
- **R40 Results with a match** (`results.tsx`) follows `ResultsScreen.md`.
  - A `ScreenHeader` with the match mark replaces 🎉. The title is "You both said yes to:", "Your group said yes to:" or "Your picks", as today.
  - **The match reveal:** the mark grows from 60% and the title rises 12px, both over `dur-reveal` on `ease-spring`.
    - It plays once when the results view first mounts in a page load. Re-renders don't replay it.
    - It doesn't play under reduced motion.
    - Nothing else on the screen animates in: no rows, no "Your plan".
  - There is no primary button. "Start a new one", "Save to My Plans" and the nudge are secondary.
  - The summary line, area line, "Your plan" and "Also a match" stay in their current order.
- **R41 No match** (`results.tsx`) follows `NoMatchScreen.md`.
  - 🤏 with its current title and subtitle. No mark and no reveal.
  - Near-miss rows have no photos, followed by the unattributed line in `body-sm` and `ink-muted`.
  - "Swipe again" is the one primary Button, and "Save to My Plans" and the nudge are secondary.
- **R42 Swipe** (`swipe.tsx`, `swipe-deck.tsx`) follows `SwipeScreen.md`. It has no header and no nav. Group progress, the counter, the deck and the Pass and Like buttons are all it shows, plus the round-2 note when there is one.

### Screens and parts the snapshot doesn't define
Each one gets Tide through tokens and the ported components only. None gets glass or the mark, because the brand book limits them to R13 and R15.
- **R43 Setup flow** (`src/app/setup/`: `ChoiceScreen`, occasion, Who, When, Which day? and the Where step in `create-form.tsx`).
  - **Step screens:** the step label is `body-sm` in `ink-muted`, and the question is in `title`.
  - **Choices:** `PickTile`s, including the 📅 day tiles. Each tile's emoji is tile art.
  - **Fields:** the time selects follow R36.
  - **Buttons:** Next and Start are primary and Back is secondary, at the bottom of the column (R23).
  - **Who stepper:** the Who step's − and + stay side by side as one stepper control, each a secondary-styled pill at least 58px tall (**Assumption A8**). The count stays in `title`.
  - There's no nav while setup is open, as today.
- **R44 Area combobox** (`src/app/area-combobox.tsx`).
  - **Field:** follows R36.
  - **Dropdown:** solid `surface-raised` with `radius-md` and a 1.5px `line-strong` ring, and no shadow (D11). Never glass, because it holds Google's suggestions and the Google Maps logo.
  - **Options:** each at least 48px tall, with the 4px `ink` left marker on a `surface-sunken` active option kept.
  - It has no animation, and the logo stays at its foot only while it has options.
- **R45 Session views:** join, share, picks, waiting for picks, waiting for the pool, waiting/done, the finish-swiping repair, not found, expired, full, moved, and the `Loading…` fallback.
  - Each uses `ScreenHeader` with its current lead emoji (D9): join 🎲, share 💌, picks ✨, waiting for picks ⏳, waiting for the pool and done ✅, not found 🔍, expired ⌛ and full 👯. The finish-swiping repair, moved and `Loading…` have no lead emoji today and get none. The occasion line on join is in `row-title`.
  - Status lines are `body-sm` or `body` in `ink-muted`, and errors are `body-sm` in `danger`.
  - Buttons sit at the bottom (R23).
- **R46 Live-match pop-up** (`match-popup.tsx`).
  - **Sheet:** a modal dialog on `surface-raised` with `radius-card` and `shadow-card`, `space-6` padding, over an opaque `surface` backdrop (**Assumption A14**).
  - **Content:** the heading "It's a match!" in `display` (hero), the matched card's emoji on its two-light art tile (`radius-tile`), the sentence and the footnote. "Keep swiping" or "Keep going" is the one primary Button.
  - **Lead (D7):** the Tide mark at 88px, still, above the heading, in place of 🎉. It has no morph and doesn't play the results reveal. It's hidden from screen readers. This amends live-match R7 (🎉 becomes the mark; the rest of R7 holds) and is a recorded deviation from the snapshot.
  - **Motion (D8):** the sheet fades in from 0 opacity and scales in from 95% over `dur-instant` (120ms) on `ease-out`, and closes in 200ms or less. Under reduced motion it appears and disappears with no animation. Nothing else in it animates: the mark doesn't grow and the heading doesn't rise. This stays within live-match R10.
  - **Unchanged:** its copy, focus handling, Escape, the label, and never auto-dismissing.
- **R47 "Your plan" and "Also a match"** (`swappable-plan.tsx`).
  - Section headings are in `row-title`, and explanations, block lines and notes in `body-sm`.
  - Rows follow R31. The swap list's buttons are secondary Buttons.
  - Nothing animates. The swap behaviour, focus and live region are unchanged.
- **R48 Group progress and summary line** (`group-progress.tsx`, `summary-line.tsx`).
  - Progress is `body` in `ink-muted`, counts only.
  - The summary line is a `surface-sunken` pill in `body-sm` and `ink`.
- **R49 Account screens:** My Plans (`/account/plans`, including past matches and the save hand-off states), Friends & groups (`/account/profiles`, including the profile editor and the friends planner), My interests, and My account (signed in, signed out with the password form, unreachable, unavailable, deleted).
  - **Surfaces:** tokens only. No glass on these screens except the capsule.
  - **My Plans entries:** they stay `surface-raised` with `radius-card`, flat (no shadow), and their buttons stack full width in one column (**Assumption A9**).
  - **Confirmations:** Remove and Delete account keep their `danger` button, stacked full width with a secondary way out.
  - **Links:** the My Plans link and the back link stay underlined links.
  - **Friends' Edit and Delete (D10):** they stay underlined text buttons, at least 48px tall, in `body-sm` and `ink-muted`, side by side in the profile row. They're the one exception to "only links are underlined" and to "buttons are full width and stacked". No other button may be underlined.

### Unchanged behaviour and housekeeping
- **R50 Nothing but the look changes.** Copy, aria-labels, `data-*` attributes, routes, Server Actions, data, the database, headers, polling, analytics and logging are unchanged. So are the product rules in D2.
  - The only change to what is rendered beyond styling: the landing 🎲, the results 🎉 and the pop-up's 🎉 become the Tide mark (R39, R40, D7). Every other lead emoji stays (D9).
- **R51** The feature adds no npm dependency, environment variable or hosted service. Figtree comes from `next/font/google`, which is already used.
- **R52** The automated checks listed in *Tests that must change* are updated to Tide. Every other existing test passes unchanged.
- **R53** The build PR updates CLAUDE.md:
  - the *Design system* section: Tide, the product name staying Swipe it out, Figtree, the glass, motion, blur, size and spacing token families, the gradient-only-on-the-mark and one-cobalt-control rules, and reduced transparency;
  - *Current status*;
  - *Later candidates*: remove the "celebratory results reveal (live-match D3)", which this feature ships.

## Data & visibility
| Data | Collected from | Who can see it | Retention / deletion |
|------|----------------|----------------|----------------------|
| None new | n/a | n/a | n/a |

Font files are static assets built into the app and served from its own origin. The device's colour-scheme, reduced-motion and reduced-transparency preferences are read only by CSS and the existing `matchMedia` call in the browser. They're never sent to the server or to analytics.

## Privacy & safety review
1. **No personal data:** complies. No field, cookie, storage or request is added. The exceptions in principle 1 (llm-call-log, real-places, area autocomplete, places-call-log, accounts, my-plans, group-profiles) are untouched.
2. **Nobody sees anyone else's individual swipes:** complies.
   - Match and near-miss rows look identical row by row, in the same order as today. No row animates, staggers or carries a mark (R31, R40, AT20).
   - The reveal plays for the whole results screen, the same for every participant, and never per row. Unanimous matches get no extra treatment.
   - The next card's growth and the stamps follow only your own drag.
3. **Results only after everyone finishes:** unaffected. Views and `resolveView` are unchanged.
   - The live-match pop-up still shows only to the second liker in a pair (live-match).
   - Group counts still come only from `groupProgress`.
4. **Unguessable links, exact group size:** unaffected. The join screen still shows only the occasion before joining.
5. **Short retention:** unaffected. Nothing is stored.
6. **Server-only data access:** unaffected. The browser still never talks to Supabase or Google, except for Google's sign-in consent page.
7. **Analytics:** unaffected. No events, props or scripts are added.

**Google's terms (principle 5's Google items):**
- The logo, "Google Maps" text, photo credit, links and the Google button keep Google's rules and files byte for byte (R33, R37, AT9).
- Glass never sits behind Google content (R13). The area dropdown stays solid (R44).
- On My Plans, past-match place rows (name, area, "Google Maps") can scroll underneath the glass capsule. At rest the sticky capsule sits after the page's end and covers nothing (`BottomNav.md`). That's transient, and it's what the snapshot specifies. The rows never show the logo. No new item is added to the legal review list.

**Third parties:**
- `next/font/google` downloads Figtree at build time on Vercel or CI, never from a visitor's browser, exactly as it does for Bricolage today.
- The reference `bundle.css` `@import`s Figtree from Google Fonts for the previews. It must not be copied (R1, R10, AT10, AT14).
- Nothing new loads from a third party at runtime.

Abuse scenarios considered:
- **Inferring who liked what from motion or styling:** a staggered row entrance, a highlight on unanimous matches, or a different treatment for near misses would hint at votes. R31, R40 and AT20 rule these out.
- **Pressure through the live match:** the pop-up still shows only to the person whose like completed the match. The mark and a 120ms entrance (D7, D8) change how it looks, not who sees it or what anyone learns.
- **Hidden failures:** an error that's unreadable in one theme or on glass would hide a failure. R16, AT17 and AT18 cover both themes and glass.
- **Tracking by a third party:** a runtime font or CDN request would expose visitors' IPs. R10, AT10 and AT14 cover it.
- **Identifying or locating anyone:** nothing new. The restyle changes presentation only.

## Acceptance tests
Automated tests are Vitest tests. Command checks (AT10, AT11) are exact shell commands, run before the PR, with their results recorded and ticked in the PR checklist (D15). Manual checks run in a real browser, in light and dark mode, at 320 × 568 and 390 × 844 (375 × 667 where stated), with reduced motion on and off, and with reduced transparency on and off. Chromium DevTools' Rendering panel emulates both media features.

### Automated
- **AT1** (R2, R3, R9) **Colour and shadow parity.**
  - **Given** `reference/tokens.json`, **When** the parity test resolves each colour and shadow token (aliases included) for light and dark, **Then** `globals.css` defines it with the light value by default and the dark value under `prefers-color-scheme: dark`.
  - **And** the snapshot has exactly 36 such tokens (33 colours, 3 shadows).
  - **And** a missing token, a wrong value in either theme, or a `--color-*` / `--shadow-*` the snapshot doesn't define fails the test. The existing fixture cases stay.
- **AT2** (R4–R8) **Type, radius, spacing, size, blur, duration and easing parity.** **Given** `tokens.json` and `globals.css`, **Then**:
  - all 9 type styles match on size, line height, weight and letter spacing, with `title` at 750 and `button` at 18px;
  - the 4 radii match, and `--radius-sm` is absent;
  - each of the 11 spacing steps equals the app's spacing scale step (N × 4px);
  - the 5 sizes, `blur-glass`, the 6 durations and the 3 easings are defined with the snapshot's exact values;
  - the counts are pinned (9, 4, 11, 5, 1, 6, 3), so a snapshot change forces a test update;
  - the hero header applies `clamp(36px, 11vw, 48px)` with line height 1.05.
- **AT3** (R10) **Font.**
  - **Given** `globals.css`, **Then** the sans stack is the Figtree variable followed by `ui-rounded, system-ui, sans-serif`.
  - **Given** `layout.tsx`, **Then** it loads `Figtree` from `next/font/google` with no fixed weight list (variable) and no `opsz` axis.
  - **Given** `src/`, **Then** no file names Bricolage.
- **AT4** (R2, R5–R8, R10, R1) **Source scan** (`design-system-scan.test.ts`). **Given** every `.ts`, `.tsx` and `.css` file under `src/app/` (and `src/` for the bundle check), **Then** it finds none of:
  - palette colours, white or black classes, legacy foreground/background classes, faded text, or `dark:` variants (as today);
  - hex or colour functions outside token definition lines, except `color-mix()` whose colour arguments are all `var(--color-…)` tokens. A `color-mix()` with any literal fails;
  - `Arial`, `Geist`, `Bricolage`, `fonts.googleapis.com` or `fonts.gstatic.com`;
  - anything from the reference bundle: `bundle.css`, `bundle.js`, `reference/components`, or the `td-` and `sio-` class prefixes;
  - Tailwind's default radius scale including `rounded-sm`, its default shadow scale, or its default blur scale;
  - a `duration-<number>` utility, or an arbitrary ms literal in a transition. The one exception is the reduced-motion spring-back's `200ms` in `swipe-deck.tsx` (R8, AT6);
  - a spacing utility off the scale (R6), except in `google-maps-attribution.tsx` and `google-button.tsx`.

  The scan's self-test gains a known-bad and a known-good sample for each new pattern.
- **AT5** (R11–R14, R33, R37) **Brand role scan.** **Given** `src/app/`, **Then**:
  - the `brand` fill appears only in the primary button style in `ui.tsx`;
  - the `brand` → `brand-end` gradient and `brand-end` appear only in the Tide mark;
  - `glass`, `blur-glass` and `shadow-float` appear only in `bottom-nav.tsx` and `action-button.tsx`, and each of those also has the reduced-transparency rule;
  - `shadow-button` appears only in the primary style, and `shadow-card` only in the card frames and the pop-up sheet;
  - `like` and `pass` appear only in `action-button.tsx` and the deck's stamps;
  - `danger` is never a background;
  - `attribution` appears only in `GoogleMapsText`, and `google-*` only in `google-button.tsx`.
- **AT6** (R28, R29, R19, D2) **Swipe constants** (`swipe-deck-constants.test.ts`). **Given** `swipe-deck.tsx`, **Then**:
  - the threshold is 100px, the flick rule is faster than 0.5px/ms and more than 30px, the fly-off is ±600px, rotation is offset ÷ 20, and the backoff is 500, 1000 and 2000 ms;
  - `FLY_MS` equals `dur-fly` read from `tokens.json` (260), and the fly transition uses the `dur-fly` and `ease-out` tokens;
  - the lift is `scale(1.02)` only while dragging and only with motion allowed;
  - the next card's scale and opacity start at 0.95 and 0.8 and grow with drag ÷ 100px, capped at 1. Under reduced motion it's full size and full opacity;
  - under reduced motion, the spring-back is 200ms on the `ease-out` token;
  - the ref guards, the drag-only stamps, the `YES` and `NOPE` literals and the unfocusable top card stay.
- **AT7** (R39–R41, R46, R50) **Copy and mark pins.**
  - `landing-shell.test.ts` asserts `mark="landing"` and no `emoji=` on the landing header. The other landing pins stay, with the `<main>` class updated (AT8) and the My Plans regex now ending at `</ScreenActions>` (D12): My Plans stays right under Start, inside the bottom button group.
  - A results test asserts `mark="match"` only in the matches branch and 🤏 in the no-match branch, with all three headings unchanged.
  - `match-popup-copy.test.ts`:
    - keeps every copy, modal, Escape, focus, no-auto-dismiss and tokens-only check;
    - replaces `ring-line` with the Tide sheet;
    - replaces `emoji="🎉"` with the small, still mark (D7). This variant is distinct from the results header's `mark="match"`, which always plays the reveal (R40). The test asserts the pop-up has no `emoji=`, never uses the revealing or morphing mark, and contains no keyframes;
    - replaces `motion-safe:duration-200` with the `dur-instant` and `ease-out` tokens under `motion-safe` (D8). It keeps the bans on durations over 200ms, `animate-`, `@keyframes`, confetti, vibration and audio, and on any transition or starting style outside `motion-safe`.
  - Live-match AT16 (entrance and exit 200ms or less; none under reduced motion) still holds unchanged.
  - Every other copy test (picks, setup, async-swipe, group, places, plan, save, moved, account, interests, profiles, plans) passes unchanged.
- **AT8** (R22, R23, R38) **Shell tests** (`shell-scan.test.ts`, `shell-pages.test.ts`).
  - The nav test requires glass, `blur-glass`, `shadow-float`, the reduced-transparency rule, a pill capsule, at most `size-column` wide, inset `space-3` plus the safe-area inset, and tabs at least 54px tall with 48px minimums.
  - It still bans `brand`, `focus`, the gradient, `fixed`, truncation and a `className` prop, and still requires sticky.
  - The `<main>` class pinned in both tests becomes the Tide column (gutter `space-7` plus safe-area, `space-12` top and bottom, content from the top) on all five shell pages.
- **AT9** (D3, R33, R37) **Google.**
  - The byte-identity checks of `public/google*` against `reference/assets/` and `google-maps-attribution.test.ts` pass unchanged.
  - A test asserts that the Google button's height class equals the primary Button's (58px) and that it uses only the `google-*` colours.
- **AT12** (R52) **Given** the branch, **When** `npm run check`, `npm test` and `npm run build` run, **Then** all pass.
- **AT26** (R44, R45, R49, D9–D11) **Decided exceptions and kept emoji.** A source test asserts:
  - **Dropdown (D11):** in `area-combobox.tsx`, the dropdown is `surface-raised` with `radius-md` and a 1.5px `line-strong` ring, and has no `shadow-` and no glass. The existing `area-combobox.test.ts` pins still pass.
  - **Friends' buttons (D10):** in `profiles-list.tsx`, the Edit and Delete text-button style keeps `underline`, a 48px minimum height, `text-body-sm` and `text-ink-muted`. `ui.tsx`'s Button styles contain no `underline`.
  - **Lead emoji (D9):**
    - each view keeps its current lead emoji literal: `join.tsx` 🎲, `share.tsx` 💌, `picks.tsx` ✨, `waiting-picks.tsx` ⏳, `waiting.tsx` and `waiting-pool.tsx` ✅, `dead-end.tsx` 🔍, ⌛ and 👯, and the no-match branch of `results.tsx` 🤏;
    - `page.tsx`, the matches branch of `results.tsx` and `match-popup.tsx` have no `emoji=` prop.

### Command checks
Run from the repo root on the finished branch, after `npm run build`, before opening the PR. Paste each command's output into the PR checklist and tick it only if it matches the expected result (D15).

- **AT10** (R10, R1) **Build output requests no Google font.**
  - **Given** a completed `npm run build`, **When** these run:
    ```sh
    grep -rlE 'fonts\.(googleapis|gstatic)\.com' .next/static
    grep -rlE --include='*.html' --include='*.rsc' --include='*.body' 'fonts\.(googleapis|gstatic)\.com' .next/server/app
    grep -rhoE --include='*.css' '@font-face\{[^}]*\}' .next/static | grep -oE 'url\([^)]*\)' | grep -vE '^url\((\.\./media/|/_next/static/media/)'
    grep -rlE --include='*.css' 'Figtree' .next/static
    grep -rliE 'Bricolage' .next/static .next/server/app
    ```
  - **Then:**
    - the first three print nothing: nothing served (`.next/static/`, and the prerendered HTML and RSC) names Google's font hosts, and every `@font-face` source is a file under `/_next/static/media/` (written as `../media/` in the built CSS);
    - the fourth prints at least one CSS file (a Figtree face is built);
    - the fifth prints nothing (no Bricolage face or name remains).
  - `.next/cache/`, `*.map` files and `next/font`'s build-time loader in server chunks are deliberately not scanned: they may name Google's URLs without serving anything from them. The metric-adjusted fallback face `next/font` generates is allowed.
- **AT11** (R50, R51) **Diff scope.**
  - **Given** the finished branch, **When** these run:
    ```sh
    git diff --name-only main...HEAD -- src/lib supabase scripts .github next.config.ts package.json package-lock.json .env.example ':(glob)src/**/*action*.ts' ':(glob)src/**/route.ts'
    git diff --name-only --diff-filter=MDR main...HEAD -- ':(glob)src/**/*.test.ts'
    git diff --name-only --diff-filter=A main...HEAD -- ':(glob)src/**/*.test.ts'
    ```
  - **Then:**
    - the first prints nothing: no change to `src/lib/` (including `session-view.ts`), `supabase/`, `scripts/`, `.github/`, any Server Action or route handler, `next.config.ts`, `package.json`, `package-lock.json` or `.env.example`;
    - the second prints exactly the existing test files listed in *Tests that must change*, and no other;
    - the third prints only the new tests listed there.

### Manual
- **AT13** (R1, R11–R15, R22, R23, R25–R49) **Every screen.** Check each state below in both themes, at 320 × 568 and 390 × 844.
  - **Then** for each:
    - the page is `surface`, cards are `surface-raised`, and rows and wells are `surface-sunken`;
    - text is only `ink` or `ink-muted` (plus `danger` for errors and `attribution` for Google);
    - at most one cobalt button shows, except in the two D13 states below, and the gradient appears only on the mark;
    - glass appears only on the nav and the Pass and Like buttons;
    - buttons are at the bottom of the column, full width and stacked;
    - nothing clips and nothing scrolls sideways;
    - the copy matches `main`.
  - **States** (trigger the server errors by stopping local Supabase, as in the previous restyle):
    1. Landing, and landing with the start error.
    2. The setup flow: occasion, Who with the stepper open, When with custom times and the invalid-window error, Which day?, and Where with suggestions open (logo at the foot) and closed, pending, and with the create error.
    3. Join.
    4. Share before and after "Copied!", and with copy failed.
    5. Picks: empty, some, all, typed, pending, and with the error.
    6. Waiting for picks, and waiting for the pool in pair and group variants.
    7. Swipe: activity cards in all six categories and an unknown one; place cards ok, loading and couldn't load; group progress; the round-2 note; "Saving…"; "All done! 🎉"; save failed with Retry.
    8. The live-match pop-up.
    9. Finish-swiping: "Wrapping up…" and its error.
    10. Waiting/done.
    11. Results with matches (curated and places, with and without "Your plan", a swap opened), and no-match with and without near misses, for a pair, a group and solo.
    12. Not found, expired, full, moved, and the `Loading…` fallback.
    13. My Plans (empty, Upcoming and Past, Invite open, Open here confirmation, Remove confirmation, Show matches), Friends & groups (empty, list, editor, delete confirmation, planner), My interests (saved, error), My account (signed out with the password error, signed in, the delete confirmation, deleted, unreachable).
  - **The two D13 states**, which are the only ones where more than one cobalt button may show:
    - Friends & groups with a profile editor open: "Save" and "Plan for friends" are both primary, and nothing else on the screen is cobalt;
    - My Plans with "Open here" confirmations open on two rows: each shows one primary "Open here", and nothing else is cobalt.

    On every other screen and state in the list, a second cobalt button fails the check.
- **AT14** (R10) **Requests.** **Given** a production build with the cache disabled, **When** the landing page, a full places session and every account screen load, **Then** the network panel shows requests only to the app's origin (plus Google's consent page during Google sign-in). Fonts come from `/_next/static/media/`, and "Rendered fonts" shows Figtree for headings, body, buttons and fields.
- **AT15** (R28–R30) **Deck feel**, with motion allowed.
  - **Drag:** dragging 90px and releasing springs the card back on the spring curve. While held, the card lifts. As it moves, the next card grows from 95% and 80% opacity, and is full size at 100px.
  - **Commit:** dragging 110px shows the YES or NOPE pill at full opacity, readable on every category art and on a photo in both themes, and the card flies off in about 260ms. A fast 40px flick commits.
  - **Buttons and keys:** the Pass and Like buttons are glass, the ✕ is grey and the ♥ green, and both bounce on press. Arrow keys commit without a stamp.
  - **Double tap:** double-tapping Like advances the counter by exactly one.
- **AT16** (R19) **Reduced motion on.**
  - Cards advance instantly, with no lift or fly-away, and the next card is already full size.
  - A short drag eases back in about 200ms.
  - The landing mark is still, and results show the mark and title with no reveal.
  - Buttons, tiles, action buttons, the Google button and nav tabs don't scale on press.
  - The pop-up appears with no animation.
- **AT17** (R20, R16) **Reduced transparency on** (DevTools emulation in Chromium). The nav capsule and the Pass and Like buttons are solid `surface-raised` with no blur. **Then** the tester records whether Safari (iOS "Reduce Transparency") and Firefox honour the setting. Where they don't, glass shows and its labels still pass AT18.
- **AT18** (R16) **Contrast**, measured with DevTools' picker on the actual composite, in both themes, at 4.5:1 or better:
  - nav labels, current and not, on the capsule while a photo row or a card scrolls beneath it;
  - `on-brand` on the primary button;
  - `ink-muted` on each surface;
  - `danger` on each surface;
  - the subtitle, help and status lines;
  - "Google Maps" on rows.

  The ♥ on the Like button and the YES stamp pass 3:1 or better (C2).
- **AT19** (R17, R18) **Focus and tap targets.**
  - Tabbing through AT13's screens shows the 3px ring with a 2px offset on every focusable element, visible around the cobalt button, on glass and on the Google button, in both themes.
  - A focused tile and a selected tile look different.
  - Every control measures at least 48 × 48. Buttons and the Google button are 58px tall, and the action buttons 68px.
  - The only controls allowed under 48 × 48 are the inline Google links (D14): "Open in Google Maps", "Photo: <name>" and "View photo" on place cards and place rows. They're the height of their text line, still focusable, and still show the focus ring. Any other control under 48 × 48 fails the check.
- **AT20** (R40, R31, principle 2) **Reveal and privacy.**
  - **Given** a pair where A liked {1, 2} and B liked {2, 3}, **When** results open, **Then**:
    - the mark grows and the title rises once;
    - no row animates;
    - reloading plays it once more, while the "Your plan" swap and polling re-renders don't replay it.
  - **Given** no match, **Then** there's no mark and no reveal.
  - **Given** a 5-person group with one unanimous and one 4-of-5 match, **Then** the two rows look identical apart from their content.
  - **Given** near misses, **Then** they're identical row by row, in today's order.
- **AT21** (R46, R15, D7, D8) **Live-match pop-up**, in a pair, liking a card the other person liked first.
  - The sheet is solid, on an opaque backdrop. The 88px Tide mark sits above "It's a match!", still: no morph, no grow, and the heading doesn't rise. No 🎉 shows. "Keep swiping" is the only cobalt.
  - With motion allowed, the sheet fades and scales in over about 120ms and closes within 200ms (DevTools Animations panel). With reduced motion it appears and disappears instantly.
  - When a pair gets several matches in a row, each pop-up enters the same quick way.
  - Escape and the button close it, and focus returns to Like.
- **AT22** (R33, R13, D3) **Google.**
  - **Cards:** an ok place card shows the plain logo, 18px tall, with its clear space, at the bottom. A photo card credits the author with an avatar and "View photo". Nothing overlaps the logo or the photo.
  - **Rows:** they show "Google Maps" in `attribution` on its own line.
  - **Sign-in button:** "Continue with Google" matches Google's colours in both themes and is as tall as "Sign in".
  - **My Plans:** at rest after scrolling to the end, the capsule covers no part of a place row.
- **AT23** (R22, R23, R24) **Layout.**
  - **Deck fit:** at 375 × 667 and 390 × 844, a pair's round-1 swipe screen shows the counter, the whole card and both action buttons without scrolling. At 320 × 568 the same holds.
  - **Thumb-first:** on landing, join, dead ends and setup steps, the content starts at the top and the buttons sit at the bottom of the column. At 390 × 844 the landing hero has `space-16` above it.
  - **Width:** no screen scrolls sideways at 320px.
- **AT24** (R13, R15, R38) **Glass and morph performance**, on a low-end Android phone (4 GB RAM or less, current Chrome stable), with Chrome remote debugging's Performance panel recording for 10 s each:
  - dragging and swiping five cards on a places deck;
  - scrolling My Plans with matches shown under the capsule;
  - idling on the landing page with the mark morphing.

  **Then** the median frame rate is at least 50 fps and no single frame takes more than 100ms. If any run fails, the build stops and reports to the owner (**Assumption A12**).
- **AT25** (R53) **Given** the build PR, **Then** CLAUDE.md:
  - describes Tide, Figtree, the new token families, glass and reduced transparency, the gradient-only-on-the-mark rule and the one-cobalt rule;
  - says the product is still called Swipe it out;
  - no longer lists the celebratory results reveal as a Later candidate.

### Traceability
| Requirement | Acceptance tests |
|-------------|------------------|
| R1 | AT4, AT10 (command), AT13 |
| R2 | AT1, AT4, AT13 |
| R3 | AT1, AT5 |
| R4 | AT2 |
| R5 | AT2, AT4 |
| R6 | AT2, AT4 |
| R7 | AT2, AT23 |
| R8 | AT2, AT4, AT6 |
| R9 | AT1, AT13 |
| R10 | AT3, AT4, AT10 (command), AT14 |
| R11 | AT5, AT13 |
| R12 | AT5, AT13 |
| R13 | AT5, AT13, AT22, AT24 |
| R14 | AT5, AT13, AT15 |
| R15 | AT13, AT16, AT20, AT21, AT24 |
| R16 | AT17, AT18 |
| R17 | AT19 |
| R18 | AT19 |
| R19 | AT6, AT16 |
| R20 | AT5, AT17 |
| R21 | AT13 |
| R22 | AT8, AT13, AT23 |
| R23 | AT8, AT13, AT23 |
| R24 | AT23 |
| R25 | AT5, AT13, AT19 |
| R26 | AT7, AT13 |
| R27 | AT13, AT15 |
| R28 | AT6, AT15 |
| R29 | AT6, AT15 |
| R30 | AT5, AT15, AT19 |
| R31 | AT13, AT20 |
| R32 | AT13, AT22 |
| R33 | AT9, AT22 |
| R34 | AT13 |
| R35 | AT13, AT19 |
| R36 | AT13, AT19 |
| R37 | AT9, AT22 |
| R38 | AT8, AT13, AT24 |
| R39 | AT7, AT13, AT23 |
| R40 | AT7, AT20 |
| R41 | AT7, AT20 |
| R42 | AT13, AT23 |
| R43 | AT13, AT23 |
| R44 | AT13, AT22, AT26 |
| R45 | AT13, AT26 |
| R46 | AT7, AT21, AT26 |
| R47 | AT13, AT20 |
| R48 | AT13 |
| R49 | AT13, AT22, AT26 |
| R50 | AT7, AT11 (command), AT13, AT26 |
| R51 | AT11 (command) |
| R52 | AT12 |
| R53 | AT25 |

## Tests that must change
- `src/app/design-tokens.test.ts`, which fails today:
  - the count 32 becomes 36;
  - the Bricolage font assertion becomes Figtree;
  - add parity for spacing, size, blur, duration and easing, a stale-token check, and the hero clamp (AT1 to AT3).
- `src/app/design-system-scan.test.ts`:
  - allow token-only `color-mix()`;
  - ban `Bricolage`, the `td-` prefix, `rounded-sm`, the default blur scale, `duration-<n>` and off-scale spacing;
  - add the brand role scan (AT4, AT5).
- `src/app/s/[code]/views/swipe-deck-constants.test.ts`: `FLY_MS = 220` becomes `dur-fly` (260) read from `tokens.json`, the CSS keyword `ease-out` becomes the token, and the static `scale-95 opacity-80` becomes the drag-proportional next card. The lift and reduced-motion checks are added (AT6).
- `src/app/shell/landing-shell.test.ts`: `emoji="🎲"` becomes `mark="landing"`, and the pinned `<main>` class changes (AT7, AT8). One more line changes (D12): in "the My Plans link sits below Start", the regex `</Button>\s*{after}\s*</>` becomes `</Button>\s*{after}\s*</ScreenActions>`. The intent is unchanged: My Plans stays right under Start, inside the bottom button group (`ScreenActions`) used on the landing page, the dead ends and results.
- `src/app/shell/shell-pages.test.ts`: the pinned `<main>` class changes (AT8).
- `src/app/shell/shell-scan.test.ts`: the nav's `bg-surface-raised`, `border-line` and no-`shadow-` pins become the glass capsule (AT8).
- `src/app/s/[code]/views/match-popup-copy.test.ts`: the `emoji="🎉"`, `ring-line` and `motion-safe:duration-200` pins become the still small mark, the Tide sheet and the `dur-instant` entrance (D7, D8, AT7).
- New: a results header test (AT7), a Google button height test (AT9) and the decided-exceptions test (AT26).
- Expected unchanged: `area-combobox.test.ts` (its `min-h-12`, `border-l-4`, `border-ink` and `bg-surface-sunken` pins and its no-animation check still hold under R44), `setup-summary.test.ts`, `google-maps-attribution.test.ts`, `place-photo.test.ts` and every copy and privacy test. If the build finds one of these must change, that's a spec question, not a silent edit.

## PR split
**Decided (D6, 2026-12-04): one PR** from `feat/tide`, built as ordered tasks with one commit each, reviewed commit by commit. The task order:
1. tokens, font and the parity tests (AT1–AT3). This commit turns the token parity test green;
2. shared components (`ui.tsx`, cards, art, rows, fields, tiles, LinkBox, Google button);
3. the deck, stamps and action buttons;
4. the nav;
5. the mark, landing and results reveal;
6. the remaining screens;
7. the pop-up;
8. the tightened source scan and brand role scan (AT4, AT5), which can only pass once every component is ported;
9. CLAUDE.md.

The intermediate commits may fail the scans or show a mixed look. CI is fully green once the PR is complete, and that's the only state production ever sees.

Why one PR:
- **Production would show a half-port.** Vercel deploys `main` on every merge. A tokens-only merge would ship a half-ported look: the primary button would be a cobalt-to-coral gradient (which Tide forbids), stamps would be square (`radius-sm` gone), and Bricolage type metrics would sit on Tide spacing.
- **Stacked PRs would merge together anyway.** Merged one at a time, every layer would go out half-done, so the stack would have to merge at once. That adds rebasing for no real benefit.
- **The branch is already red.** Commit 16668cc broke CI, so the first reviewable unit has to include the token port and its tests. With one PR, the branch is red until the PR is complete, and nothing red reaches `main`.
- **Precedent.** The previous restyle shipped as one PR of ten tasks.

## Deploy notes
- Merge only. There's no `npx supabase db push`, no environment variable, no dashboard or quota step and no `auth:check`. `npm run build` on Vercel downloads Figtree at build time, as it downloads Bricolage today.
- After merge, run AT14 once against production. No tester briefing is needed beyond "the look changed".

## Proposed copy
None. All copy is unchanged (R50). The Tide mark is decorative and hidden from screen readers. It replaces the 🎲 and 🎉 leads, which were also hidden.

## Conflicts found (for the owner)
- **C1 "All done! 🎉"** in the deck puts an emoji inside a sentence, which the brand book's *Voice* section forbids. The owner's rule that every copy string stays wins, so it stays (**Assumption A11**).
- **C2 The ♥ and YES in `like`** pass 3:1 as icon or 22px+ bold text, not 4.5:1. The snapshot quotes 3.58:1 or better on glass over any photo, and 4.96:1 on `surface-raised` in light. The owner's 4.5:1 rule is about text pairs. This spec treats them as icon-sized, as the previous restyle did (R16, AT18). The owner should know.
- **C3 Live-match R7 and R10 (resolved 2026-12-04).** Live-match R7 required 🎉 in the pop-up; the brand book's match moment uses the mark. D7 amends live-match R7: the small, still mark replaces 🎉, and the rest of R7 holds. D8 keeps the entrance at 120ms, so live-match R10 and AT16 are unchanged.
- **C4 Undefined parts that break a Tide rule.** Resolved 2026-12-04:
  - Friends' underlined Edit and Delete stay as they are, as the one recorded exception to the underline rule (D10).
  - The area dropdown drops `shadow-card` and becomes flat with a ring (D11).

  Recorded deviations and assumptions that remain:
  - the pop-up's small, still mark is a third mark state the snapshot doesn't draw (`ScreenHeader.md` has only the morphing landing mark and the revealing match mark). It's an accepted deviation (D7), until a snapshot refresh adds it (*Later*);
  - the Who stepper's side-by-side − and + (A8);
  - the live-match sheet keeps `shadow-card`, though a sheet isn't a deck card (A16).
- **C5 The reference deck uses `touch-action: pan-y`;** the app uses `none`. The app keeps its own behaviour (A4).
- **C6 `prefers-reduced-transparency`** isn't honoured by every browser. AT17 records which ones do. Where it isn't, glass shows, and its contrast still passes.
- **C7 Older browsers** without the CSS `linear()` easing drop spring transitions and jump to the end state. Without `backdrop-filter` they show the 86%-opaque glass colour unblurred. Both degrade safely.
- **C8 CI is red on `feat/tide`** until the token port lands (16668cc).

## Assumptions
- **A1:** The committed snapshot wins over the live artifact (R1).
- **A2:** Thumb-first (buttons at the bottom of the column, content from the top) applies to every screen with buttons, not only the four the snapshot draws. The brand book states it as a principle (R23).
- **A3:** A "tall screen" for the landing hero's `space-16` means a viewport at least 800px tall (R23).
- **A4:** Where the reference deck differs from the app's behaviour, the app's behaviour is kept, as the previous restyle decided for reference deck differences: `touch-action: none`, a top card that can't take focus, and stamps on drag only (R28).
- **A5:** `display` keeps 42px / 44px as its token for parity, and the hero applies the fluid clamp the token's usage note gives (R4).
- **A6:** Two-token `color-mix()` blends are allowed for the art and the mark's glow, since they introduce no new colour (R2).
- **A7:** Superseded by D11 (2026-12-04).
- **A8:** The Who step's − and + are one stepper control, so they stay side by side as secondary-styled 58px pills. Along with Friends' Edit and Delete (D10), this is an exception to "buttons never side by side" (R43).
- **A9:** My Plans entries stay `surface-raised` cards with `radius-card`, flat, with their buttons stacked full width (R49).
- **A10:** Superseded by D9 (2026-12-04). The brand book's emoji list is read as examples, not a closed list.
- **A11:** "All done! 🎉" stays as written (C1).
- **A12:** If AT24 fails, the build stops and the owner decides. There's no silent fallback such as dropping the blur.
- **A13:** Where `prefers-reduced-transparency` isn't supported, glass shows as designed (R20, C6).
- **A14:** The live-match sheet stays solid on an opaque `surface` backdrop. Glass is ruled out because the sheet holds paragraphs (R13, R46).
- **A15:** There is no favicon, icon or social-image change. The mark is not a logo.
- **A16:** The live-match sheet keeps `shadow-card`, as it has today, so it reads as a raised card over the opaque backdrop. This bends Tide's "`shadow-card` is for the deck's top card" rule, and is listed in C4. If the owner wants it strict, the sheet goes flat (R3, R46).

## Open questions
None open. The first draft's six questions were answered on 2026-12-04 with the recommended option each time (D6–D11). The owner still has to approve the whole spec explicitly before it moves to `approved`.

## History
- 2026-12-04 draft written
- 2026-12-04 revised with the owner's answers to all six open questions (each the recommended option; status stays `draft`):
  - new decisions D6 (one PR), D7 (the pop-up is led by the small, still Tide mark, amending live-match R7, a recorded deviation from the snapshot), D8 (the pop-up enters over `dur-instant`, within live-match R10), D9 (every other lead emoji stays), D10 (Friends' Edit and Delete stay underlined text buttons, the one exception) and D11 (the area dropdown is flat, with a ring);
  - R15, R44, R45, R46, R49 and R50 now state these as decided;
  - AT7 and AT21 made concrete for the pop-up, and AT26 added for the dropdown, the Friends buttons and the kept emoji; traceability updated;
  - C3 resolved, C4 split into resolved items and remaining deviations, A7 and A10 superseded, *PR split* marked decided, and *Later* gains the snapshot refresh for the still mark; open questions removed.
- 2026-12-04 approved by the owner as drafted, accepting assumptions A8 (the Who stepper stays side by side) and A16 (the live-match sheet keeps `shadow-card`)
- 2026-12-04 amended with four owner decisions made while reviewing the plan (status stays `approved`; no fresh approval needed): D12 (one `landing-shell.test.ts` regex now ends at `</ScreenActions>`, added to *Tests that must change* and AT7), D13 (two exceptions to R11's one-primary rule: Friends & groups' "Plan for friends" with an editor's "Save" open, and several My Plans "Open here" confirmations; R11 and AT13 updated), D14 (inline Google links exempt from R18's 48 × 48; R18 and AT19 updated) and D15 (AT10 and AT11 reclassified as command checks with exact commands, in a new *Command checks* subsection; traceability marked). No requirement was renumbered.
- 2026-12-04 status set to `building`: the owner approved the plan
