Tide is the look of **Swipe it out**, the app that helps 1 to 6 people decide what to do together. Everyone swipes their own deck of activities, and they only ever see what most of them said yes to. Tide makes that feel like calm water with one warm moment: cool, airy surfaces, a single cobalt action per screen, floating glass controls, and the cobalt-to-coral gradient saved for the moment you match. It should feel like a game you pass across the table, never like a form. One hand, one thumb, one decision at a time.

## Principles

- **The card is the interface.** Each screen has one big thing on it: a card, a result or a button. Everything else is `ink-muted` and small.
- **No is easy.** Pass is neutral (`pass`), never red. A passed card just leaves. Nobody ever sees anyone else's individual swipes, and the UI never hints at them: results show matches only, with no counts, names or marks for unanimous ones.
- **Calm, then warm.** Surfaces stay cool and quiet. The warm coral appears only inside the match gradient, so the moment of overlap is the only warm thing you see.
- **One cobalt control per screen.** `brand` fills the screen's single primary button, and some screens (results with a match) have none. No other control is cobalt; the focus ring and the Tide mark are the only other places it appears.
- **Fluid, not busy.** Things move like water: they follow the finger, settle with a small spring and never jump. One orchestrated moment per screen at most.
- **Thumb-first.** Primary actions sit at the bottom of the column, full width, `size-button` tall. On desktop there's no thumb, so they follow the content instead (see *Desktop*).

## Voice and copy

- Write like a friend texting. Short sentences, contractions, "you" and "you both" ("you all" in groups). Never "users".
- Sentence case everywhere except the stamps: **YES** and **NOPE**.
- Name the feeling first and the fact second: "No perfect match this time." not "0 matches found."
- Real copy: "Can't decide what to do?" · "Swipe it out." · "You both said yes to:" · "You were close on these:" · "One of you liked each of these." · "Fresh deck?" · "Couldn't save your last swipe".
- Button labels are verbs of two or three words: "Start swiping", "Copy link", "Swipe again", "Save to My Plans". Show progress with an ellipsis: "Starting…", "Saving…". Never a spinner.
- **Emoji:** the landing page and the match moment use the Tide mark, not an emoji. Other screens may lead with one emoji at most, only where it adds feeling: 💌 share, ✨ picks, ⏳ waiting, 🤏 near miss. Never emoji inside sentences or buttons. Card and tile emoji are illustrations, not text.

## Colour

- `surface` is the page, `surface-raised` is anything solid on it (cards, the text field, a selected pick tile), `surface-sunken` is a well (rows, the link box, chips, unselected tiles). Never stack a surface on itself.
- Text is `ink`, with `ink-muted` for secondary copy. They're the only two text colours, except Google's "Google Maps" credit in `attribution`. Never fade `ink` with opacity.
- **Cobalt** (`brand`) fills the primary button, with `on-brand` text. It's never a background for paragraphs, and never a selection or nav colour.
- **The match gradient** runs from `brand` to `brand-end` (cobalt to coral), at 135°. It appears only on the Tide mark (landing and the match reveal) and the cover. Never on buttons, never behind text.
- `like` draws the Like button and the YES stamp, `pass` the Pass button and the NOPE stamp. Nowhere else, so they always mean yes and no.
- `danger` is for error text (with words that say what went wrong and what to do) and the `danger` button's outline and label. Always text or outline, never a fill, so it can't be mistaken for the coral of the gradient.
- **Glass** (`glass` with `blur-glass`) is for floating chrome only: the nav (the bottom capsule on phones, the top bar on desktop) and the Pass and Like buttons. Never cards, rows, sheets or anything that holds paragraphs. When the system asks for reduced transparency, glass becomes `surface-raised` with no blur.
- **Category art** is two soft lights: `cat-<category>-from` glowing from the top-left and `cat-<category>-to` from the bottom-right, over a 135° blend of the two. Six categories (food, entertainment, active, outdoors, culture, chill) plus `cat-neutral-*` for unknown ones and loading cards. Art only: never text on it.
- Dark mode follows the system setting. Every colour has a dark value, so never hard-code white or black (except `on-brand`).

## Type

- One family, `sans` (Figtree), at every size. It's round, open and friendly, and it holds up at 13px. Self-host it with `next/font/google` (variable, weights 300–900); never load it from Google at runtime.
- `display` once per screen at most (the landing hero, the match reveal), fluid from 36 to 48px. `title` for screen headings, `card-title` on cards, `row-title` in rows, tile labels and field labels.
- `body` for blurbs and subtitles, `body-sm` for row blurbs, the share link, help and status lines and Google credits, `button` for button labels, `caption` for the counter, chips and nav labels.
- `stamp` for YES and NOPE only, always uppercase.
- Headings get `text-wrap: balance`. Centre text in the content column; left-align it inside a card, a row or a field.

## Spacing and layout

- One centred column, at most `size-column` wide, with a `space-7` side gutter and `space-12` top and bottom padding (plus the safe-area insets). On desktop, three screens go wide (see *Desktop*); every other screen keeps this column.
- Sections are `space-6` apart, buttons and rows `space-3`. Card bodies are padded `space-6`. Put `space-8` above the primary actions.
- The deck is at most `size-deck` tall (and 60vh), so the Pass and Like buttons always fit below it, `space-5` from the deck and `space-10` apart.
- Spacing steps are 4, 8, 12, 16, 20, 24, 28, 32, 40, 48 and 64px. Don't invent values between them.

## Shape and elevation

- Everything is soft and generous. `radius-card` on cards, `radius-md` on rows, wells, pick tiles and the multi-line field, `radius-tile` on 56px art tiles, `radius-pill` on every button, chip, stamp, single-line field, the nav capsule and the action buttons. Nothing is square.
- Three shadows, each for one role: `shadow-card` on the top card of the deck, `shadow-float` on glass chrome, `shadow-button` on the primary button. Rows and wells are flat: they're separated by `surface-sunken`, never by a shadow or a border.
- Secondary controls are outlined with a 1.5px `line-strong` ring. `line` is for decorative hairlines only.

## Motion and gestures

Tide moves like water: it follows, overshoots a little and settles. All motion uses the `duration` and `easing` tokens.

- **Drag.** The card follows the finger, rotates by the drag distance ÷ 20 degrees and lifts to 102% while held.
- **The next card follows the drag.** It waits underneath at 95% scale and 80% opacity, and grows towards 100% as the top card is dragged towards the threshold.
- **Commit.** A swipe commits past 100px of drag, or on a flick faster than 0.5px/ms that has moved more than 30px. Otherwise the card springs back to the centre over `dur-settle` on `ease-spring`.
- **Fly away.** The card slides 600px off-screen over `dur-fly` on `ease-out`, towards the side it was swiped. The next card settles into place over `dur-settle` on `ease-spring`.
- **Stamps.** YES (top-left, for a right drag) and NOPE (top-right, for a left drag) fade in with the drag and reach full opacity at the 100px threshold. They're `stamp` type on a `surface-raised` pill sticker with a 3px ring in `like` or `pass`, tilted 12°, `space-4` in from the corner. They follow the finger only: a button or arrow-key swipe flies away without one.
- **Press.** Buttons and tiles scale to 0.96, the round action buttons to 0.90, over `dur-press` on `ease-spring`, so the release has a small bounce.
- **The match reveal.** On the results screen the Tide mark grows from 60% and the title rises 12px into place over `dur-reveal` on `ease-spring`. It's the one orchestrated moment; nothing else animates in.
- **The Tide mark** on the landing page morphs slowly (`dur-morph`, `ease-in-out`, alternating). It's the only ambient motion in the app.
- **Keyboard.** The left arrow passes and the right arrow likes.
- **Reduced motion.** With `prefers-reduced-motion`, there's no fly-away, lift, morph or reveal: cards advance instantly and the next card appears at full size. A card released short of the threshold still eases back to the centre over 200ms on `ease-out`, so it doesn't jump. The press scale is skipped.

## Navigation

- **Four places, one capsule.** Plans, Friends, Interests and Account are joined by `BottomNav`, a floating glass capsule at the bottom of those four screens only. On desktop the same capsule becomes `TopNav`, at the top. Session screens and the setup flow never show it: inside a session, the card is the whole screen.
- **It stays quiet.** `glass`, `ink` and `ink-muted` only, never `brand`, the gradient or `focus` colours, so the screen's cobalt button is still the loudest thing on it. The current tab is a filled icon on a `surface-sunken` pill, not colour alone.
- **Primary actions stay above it**, at the bottom of the column, never in the capsule.
- **Plain links.** No badges, counts, names or sign-in state, ever.

## Desktop

Tide was born on a phone, and the phone is still the design. Desktop is the same screens with more room, never a second UI: same components, same copy, same reading order, same roles. Only placement changes.

- **One breakpoint.** At `breakpoint-desktop` (1024px) and wider, the rules below apply. Below it, every screen is exactly the phone layout, nav and spacing included. Nothing else switches on width (the picks-style tile grids keep their existing three-across step at 640px, inside the column). The width is read only by CSS in the browser: the server sends the same page to everyone, and nothing stores or reports it.
- **The nav moves to the top.** On the four app screens, `TopNav` replaces `BottomNav`: the same glass capsule, laid out in a row, sticky at the top of the window, at most `size-page` wide. Same tabs, labels, icons, order and current-tab rule; same "never on a session screen, the friend link page or while setup is open". It's still the quietest thing on the screen.
- **Columns stay columns.** Every screen except three keeps the phone column: `size-column` wide, centred under the bar (or in the window, where there's no nav), content from the top, `space-12` padding. Nothing stretches: a row, card, field or button is never wider than `size-column`.
- **Actions follow the content.** With no thumb to reach for, a column's `Button`s sit `space-8` under the last of its content instead of at the bottom of the window. They stay full column width and stacked, in the same order.
- **Three screens go wide.** Landing (setup closed), Results with "Your plan", and My Plans use two `size-column` columns, `space-16` apart, centred: `size-page` (864px) in all. Columns are top-aligned (the landing's are centred on each other). The start column is always the one read first; nothing reads across. When a wide screen has only one column's worth of content, it's a column screen.
- **The page width.** `size-page` caps the wide layouts and the top bar's capsule; on wider windows both are centred and the extra width is plain `surface`. The side gutter stays `space-7`. The top bar and the content share edges, so the page reads as one block.
- **Roles hold at every width.** One primary (cobalt) button per screen, with the same two exceptions. `shadow-button` only on it, `shadow-card` only on deck cards and the live-match pop-up. Glass only on the nav (either form) and Pass and Like. `like` and `pass` only in the deck. The Tide mark only on the landing hero and the match reveal, never in the bar. One `display` heading at most.
- **The deck doesn't grow.** The swipe screen stays a column, the deck at most `size-deck` and 60vh tall, Pass and Like below. Mouse drag, click and the arrow keys all work. One quiet line, "← Pass · Like →" in `caption` `ink-muted`, sits `space-5` under the buttons on desktop only (see `SwipeScreen`). A card never gets bigger to fill a desk-sized screen.
- **Touch still works.** Landscape tablets reach the breakpoint, so nothing appears only on hover, and every target stays at least `size-tap`. Hover may darken a nav tab's label to `ink`, nothing more.
- **Zoom wins.** At 200% zoom a laptop window is phone-width and gets the phone layout, bottom nav and thumb-first actions included. That's intended.
- **No new chrome.** No footer, sidebar, hero image, banner or second nav. The landing explainer and the deck's keyboard hint are the only desktop-only content.

## Iconography and imagery

- **The Tide mark** is the app's only brand shape: a soft, irregular blob filled with the match gradient (`brand` to `brand-end`, 135°), with a light glow at its top-left. It appears on the landing hero and the match reveal, and nowhere else. It is not a logo; the name "Swipe it out" is set in `display` type.
- Card art is one large emoji (about 96px) on its category's two-light art. It's the only illustration style. The one kind of photo is a real place's own photo from Google, on place cards and match rows; with none, the kind's emoji on its art takes its place.
- The action glyphs are text characters: ✕ for Pass and ♥ for Like, at 30px. Every glyph-only button has an `aria-label` ("Pass", "Like").
- The nav's four icons (a die, two people, a sparkle, a head and shoulders) are the app's only drawn icons: inline SVG, 24px grid, 2px stroke with round caps and joins in `currentColor`, filled on the current tab. Never an icon font or library.

## Google attribution and place cards

Place cards and rows show Google's content (photo, name, area, rating, price), so they carry Google's credit. These are Google's rules, not Tide's style: keep them exactly.

- **The whole card or row is Google's container.** On an ok place card or row, everything inside comes from Google Maps. Our own parts (the counter, the Pass and Like buttons, headings, near-miss copy) stay outside it.
- **Cards show the logo.** Google's official logo files, unmodified, 18px tall (16–19px allowed), with at least 10px clear left, right and top and 5px below, labelled "Google Maps". The plain logo (`GoogleMaps_Logo_Gray.svg` in light, `GoogleMaps_Logo_White.svg` in dark), at the bottom of the card body, on every ok card. One logo per card.
- **Rows show the words.** "Google Maps" in `body-sm`, weight 400, in `attribution`, never translated, wrapped or re-capitalised.
- **Every photo is credited.** "Photo: <author>" linked to their profile, then "View photo" linked to the photo on Google Maps. Cards add the author's 20px avatar before it; rows leave it out.
- **No Google content, no credit.** Loading and couldn't-load cards and rows show the kind's emoji, its label ("Restaurant"), a status line and "Open in Google Maps", and nothing of Google's.
- **Nothing loads from Google.** Photos, avatars and the logo come from our own server. Google URLs appear only as links people tap, which open in a new tab with no referrer.
- **Links are underlined** and take the colour of the text around them. They're the only underlined text.
- **Fixed copy:** "Open in Google Maps" · "4.5 ★ (1,203)" · "₹₹" (the place's own currency symbol, "$" with none; read out as "Price level 2 of 4") · "Photo: <author>" · "View photo" · "Loading…" · "Couldn't load this place right now." · **Try again** · "Couldn't load details.".
- `attribution` is for Google's credit only. Never use it, or the logo, anywhere else. Glass never sits behind Google content.

## Accounts

- **The Google button is Google's.** "Continue with Google" (`GoogleSignInButton`) follows Google's sign-in branding guidelines exactly: `google-fill`, `google-stroke` and `google-text`, the official standard-colour G (20px, unmodified, self-hosted) and Google's padding. It's the only control in Google's colours; never use the `google-*` tokens or the G anywhere else. No glass, gradient or shadow on it.
- **Equal prominence.** It's full width and `size-button` tall, exactly like the password form's "Sign in" button.
- **Destructive actions are outlines, never fills.** "Delete account" is the `danger` button, always after a confirmation screen that says what will be lost, with "Keep my account" as a `secondary` button beside it. Nothing is deleted from the first tap.
- **Password fields** are plain one-line text fields with `type="password"`. No sign-up link, no "forgot password" link, no show-password toggle.

## Components

- **Screen layout:** a `ScreenHeader` at the top, then the content (`SwipeDeck`, a list of `ResultRow`s or `PlaceResultRow`s, a `LinkBox`, a grid of `PickTile`s), then `Button`s at the bottom of the column, then `BottomNav` on the four app screens only. On desktop: `TopNav` first, then the same column (or a wide layout), with the `Button`s `space-8` under the content.
- `ActivityCard`, `PlaceCard`, `Chip` and `ActionButton` are the deck's parts. Use them directly only for a custom deck.
- The picks screen is a grid of `PickTile`s, a `TextField` and a primary `Button`. Selection is never cobalt: a raised tile with a 2px `ink` ring and a ✓.
- States without their own component (Loading…, Saving…, retry prompts, inline errors) use what's here: `body-sm` in `ink-muted` for status, `danger` for errors, a `secondary` Button for Retry.
- Real places: `PlaceCard` in the deck and `PlaceResultRow` in results, built from `PlacePhoto`, `GoogleMapsLogo` (cards), `GoogleMapsText` (rows), `PhotoCredit` and `GoogleLink`.
- Accounts: one `GoogleSignInButton`, then the email and password `TextField`s and a primary `Button`.
- Components take no `className`. Their look comes only from tokens, so change a token rather than overriding a component.

## Accessibility

- Every text pair passes 4.5:1 in both themes, `on-brand` passes on both gradient stops, and `ink-muted` passes on glass over any photo. Don't introduce lighter greys or more transparent glass.
- `like` and `pass` are never the only signal: stamps carry words, buttons carry glyphs and labels.
- One global 3px solid `focus` ring with a 2px offset on every focusable element. No per-component focus styles, no `outline: none`.
- Tap targets are at least `size-tap`; buttons are `size-button` and the action buttons `size-action`.
- Landmarks are named: the nav is a `nav` labelled "Main" in both forms, its current tab has `aria-current="page"`. Exactly one is in the accessibility tree at any width.
- Respect `prefers-reduced-motion` (see *Motion*) and `prefers-reduced-transparency` (glass becomes solid).
- Disabled controls (only while pending) drop to 60% opacity and keep their pending label, so the state is in the words.

## Using it in the app

- Tokens become CSS custom properties in `globals.css`: light values in `@theme static`, dark values under `@media (prefers-color-scheme: dark)`. The previews here switch themes with `data-theme` instead; the values are the same.
- Shadows, `duration` and `easing` tokens live outside `@theme`, as plain custom properties, so dark overrides apply.
- `breakpoint-desktop` becomes `--breakpoint-desktop` in `@theme static`, which gives Tailwind a `desktop:` variant; use only that variant for desktop rules. `size-page` is a plain `:root` property like the other sizes (`max-w-(--size-page)`).
- `components/bundle.js` and `bundle.css` are a reference implementation. Port them to the app's components; never load them, React or a font from a third party at runtime.
- Google's logo files come from the repository's own copies, byte for byte. The copies in this system's Assets are for viewing only (the store rewrites SVG markup), and the previews here embed the original bytes.
