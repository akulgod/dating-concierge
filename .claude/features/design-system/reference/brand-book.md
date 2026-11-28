Swipe it out helps two people decide what to do together. Each of them swipes through the same deck of activities on their own, and they only ever see what they both said yes to. The design should feel like a game you pass across the table, never like a form. One hand, one thumb, one decision at a time.

## Principles

- **The card is the interface.** Each screen has one big thing on it: a card, a result or a button. Put everything else in `ink-muted` and keep it small.
- **No is easy.** Passing is neutral, not red. A card the user passes just leaves, without a buzz or an alarm colour. Nobody ever sees the other person's individual swipes, and the UI never hints at them.
- **Reward the overlap.** Spend the brand gradient on moments of joy: the primary action and the match reveal. Don't use it as decoration.
- **Thumb-first.** Put primary actions at the bottom of the column, full width, and at least `size-tap` tall.

## Voice and copy

- Write like a friend texting, not like an app explaining itself. Use short sentences and contractions, and say "you" and "you both". Never say "users".
- Use sentence case everywhere except the stamps, which are uppercase: **YES** and **NOPE**.
- Name the feeling first and the fact second: "No perfect match this time." not "0 matches found."
- Real copy to match: "Can't decide what to do?" · "Swipe it out." · "You both said yes to:" · "You were close on these:" · "One of you liked each of these." · "Fresh deck?" · "Couldn't save your last swipe".
- Button labels are verbs of two or three words: "Start swiping", "Copy link", "Swipe again", "Start a new one". Show progress with an ellipsis: "Starting…", "Saving…".
- An emoji may lead a screen, one per screen at most (🎲 landing, 💌 share, ✨ picks, ⏳ waiting, 🎉 match, 🤏 near miss). Never put emoji inside sentences or buttons. The one exception is art: an activity card's emoji and a pick tile's emoji are illustrations, not text.

## Colour

- Use `surface` for the page, `surface-raised` for cards and `surface-sunken` for wells (rows, the link box, chips). Never stack the same surface on itself.
- Set text in `ink`, with `ink-muted` for secondary copy. These are the only two text colours on surfaces, except Google's "Google Maps" credit in `attribution` (see *Google attribution and place cards*). Don't fade `ink` with opacity.
- **The brand gradient** runs from `brand` to `brand-end`, left to right (`to right`) on buttons. Put text on it only in `on-brand`. Use it for: the primary button, the match reveal and the logo moment. It is never a background for paragraphs.
- Draw the Like button and the YES stamp in `like`, and the Pass button and the NOPE stamp in `pass`. Use them nowhere else, so they always mean "yes" and "no".
- Use `danger` only for error text, always with words that say what went wrong and what to do, and for the `danger` button (see *Accounts*).
- **Card art** gives each category its own gradient, from `cat-<category>-from` (top-left) to `cat-<category>-to` (bottom-right): food, entertainment, active, outdoors, culture and chill. Use these only behind card art and the result-row art tile. Never set text on them.
- Dark mode follows the system setting. Every token has a dark value, so never hard-code white or black (except `on-brand`).

## Type

- Use one family, `sans` (Bricolage Grotesque), at every size. It is chunky, a little quirky and very readable.
- Use `display` once per screen at most (the landing hero, the match reveal), `title` for screen headings, `card-title` on cards and `row-title` in result rows.
- Set body copy in `body`, row blurbs, the share link and footnotes in `body-sm`, button labels in `button` and counters and chips in `caption`.
- Use the `stamp` style for YES and NOPE only, always uppercase.
- Centre the text in the content column. Left-align it only inside a card or a row.

## Spacing and layout

- Use one centred column, at most `size-column` wide, with a `space-6` side gutter and `space-12` top and bottom padding.
- Stack sections `space-6` apart, buttons and rows `space-3` apart, and pad the inside of a card `space-5`.
- Keep the deck at most `size-deck` tall (and at most 58vh), so the Pass and Like buttons always fit on screen below it.
- Space the Pass and Like buttons `space-10` apart, `size-action` round, with Pass on the left and Like on the right, matching the swipe directions.

## Shape and elevation

- Everything is soft. Use `radius-card` for cards, `radius-md` for rows and wells, `radius-tile` for small art and `radius-pill` for every button and chip. Nothing is square.
- Use two shadows only: `shadow-card` on the top card of the deck and `shadow-button` on the primary and action buttons. Rows and wells are flat: separate them with `surface-sunken`, not with shadows or borders.
- Give cards a 1px `line` ring so they hold their edge in dark mode.

## Motion and gestures

These are the real values from the swipe deck. Keep them in sync.

- **Drag.** The card follows the finger and rotates by the drag distance ÷ 20 degrees.
- **Commit.** A swipe commits past 100px of drag, or on a flick faster than 0.5px/ms that has moved more than 30px. Otherwise the card springs back to the centre.
- **Fly away.** The card slides 600px off-screen in 220ms ease-out, towards the side it was swiped.
- **Stamps.** YES (right) and NOPE (left) fade in with the drag, reaching full opacity at the 100px threshold. They're tilted 12°, sit `space-4` in from the top corners and are drawn as a 4px ring in `like` or `pass` with `radius-sm` corners, on a `surface-raised` sticker so they read on any card art.
- **The next card** waits underneath at 95% scale and 80% opacity.
- **Press.** Buttons scale to 0.95 when pressed, and the round action buttons to 0.90.
- **Keyboard.** The left arrow passes and the right arrow likes.
- **Reduced motion.** If `prefers-reduced-motion` is set, skip the fly-away and advance instantly. A card released short of the threshold still eases back to the centre.
- **No stamp on taps.** The stamps follow the finger only. A swipe made with a button or an arrow key flies away without one.

## Navigation

- **Four places, one bar.** Plans, Friends, Interests and Account are joined by `BottomNav`, pinned to the bottom of those four screens only. Session screens and the setup flow never show it: inside a session, the card is the whole screen.
- **It stays quiet.** Neutral surfaces and inks only, never the brand gradient, `brand` or `focus`, so the screen's primary button is still the loudest thing on it. The current tab is marked by a filled icon on a `surface-sunken` pill, not by colour alone.
- **Primary actions stay above it**, at the bottom of the column, never in the bar.
- **Plain links.** No badges, counts, names or sign-in state, ever.

## Iconography and imagery

- Card art is a single large emoji (about 96px) centred on the category gradient. It's the only illustration style. Don't mix in clip art. The one kind of photo is a real place's own photo from Google, on place cards and match rows; when there's none, the kind's emoji on its gradient takes its place.
- The action glyphs are text characters, not an icon font: ✕ for Pass and ♥ for Like, at 30px. Every glyph-only button has an `aria-label` ("Pass", "Like").
- The bottom nav's four icons (a die, two people, a sparkle, a head and shoulders) are the app's only drawn icons: inline SVG line drawings, 2px stroke in `currentColor`, filled in on the current tab. Never an icon font or library, and never anywhere else.
- There's no logo yet. Set the name "Swipe it out" in `display` type.

## Google attribution and place cards

Place cards and rows show Google's content (photo, name, area, rating, price), so they carry Google's credit. It's a rule, not a style: keep it exactly as below.

- **The whole card or row is Google's container.** On an ok place card or row, everything inside comes from Google Maps. Our own bits (the counter, the Pass and Like buttons, headings, near-miss copy) stay outside it.
- **Cards show the logo.** Use Google's official logo files from `assets/google-maps/`, unmodified, 18px tall (16–19px allowed), with at least 10px clear left, right and top and 5px below, labelled "Google Maps". Use the plain logo at the bottom of the card body, under the text, on every ok card. One logo per card.
- **Rows show the words.** "Google Maps" in `body-sm`, weight 400, in the `attribution` colour, never translated, wrapped or re-capitalised.
- **Every photo is credited.** "Photo: <author>" linked to their profile, then "View photo" linked to the photo on Google Maps. Cards add the author's avatar before it; rows leave it out.
- **No Google content, no credit.** Loading and couldn't-load cards and rows show the kind's emoji, its label ("Restaurant"), a status line and "Open in Google Maps", and nothing of Google's: no logo, no "Google Maps", no credit.
- **Nothing loads from Google.** Photos, avatars and the logo come from our own server. Google URLs appear only as links people tap, which open in a new tab with no referrer.
- **Links are underlined** and take the colour of the text around them. They're the only underlined text.
- **Fixed copy:** "Open in Google Maps" · "4.5 ★ (1,203)" · "₹₹" (the place's own currency symbol, "$" with none; read out as "Price level 2 of 4") · "Photo: <author>" · "View photo" · "Loading…" · "Couldn't load this place right now." · **Try again** · "Couldn't load details.".
- `attribution` is for Google's credit only. Never use it, or the logo, anywhere else.

## Accounts

The optional account area has the app's only third-party-branded control and its only destructive action.

- **The Google button is Google's.** "Continue with Google" (`GoogleSignInButton`) follows Google's sign-in branding guidelines exactly: Google's fill, border and label colours (`google-fill`, `google-stroke`, `google-text`), the official G from `assets/google/`, unmodified and self-hosted, and Google's padding. It's the only control in Google's colours. Never use the `google-*` tokens or the G anywhere else, and never put Google's colours on our own controls.
- **It's no more and no less prominent than the password form.** Both are full-width and the same height, so neither way to sign in looks second-best.
- **Destructive actions are red outlines, never red fills.** "Delete account" is the `danger` button. It always comes after a confirmation screen that says what will be lost, and that screen's way out ("Keep my account") is a `secondary` button beside it. Nothing is deleted from the first tap.
- **Password fields** are plain text inputs with `type="password"`. There's no sign-up link, no "forgot password" link and no show-password toggle.

## Components

Load `tokens.css`, `components/bundle.css` (which also loads Bricolage Grotesque from Google Fonts), React 18 and `components/bundle.js`. The components are then on `window.SwipeItOut`.

In the product itself, these files are a reference, not a dependency. Port the components into the app's own code, and self-host the font (`next/font/google` downloads it at build time). Never load fonts or scripts from a third party at runtime, because that would send visitors' IP addresses to someone else.

- **Screen layout:** a `ScreenHeader` at the top, then the content (`SwipeDeck`, a `ul` of `ResultRow`s or a `LinkBox`), then `Button`s at the bottom of the column.
- `ActivityCard`, `Chip` and `ActionButton` are the deck's parts. Use them directly only for a custom deck.
- The picks screen is a grid of `PickTile`s, a `TextField` and a primary `Button`. Selection never uses the brand gradient: one gradient per screen, on its primary button.
- States without a component of their own (Loading…, Saving…, retry prompts, inline errors) use what's here: `body-sm` in `ink-muted` for status, `danger` for errors, and a secondary `Button` for Retry.
- Real places: the deck shows `PlaceCard`s, and the results show `PlaceResultRow`s. Both are built from `PlacePhoto`, `GoogleMapsLogo` (cards), `GoogleMapsText` (rows), `PhotoCredit` and `GoogleLink`.
- App shell: `BottomNav` closes the Plans, Friends & groups, My interests and My account screens, after the primary `Button`s. Never on a session screen or during setup.
- Accounts: the sign-in screen has one `GoogleSignInButton`, then the email and password `TextField`s and a primary `Button`. The account page and the confirmation screen use `Button`s, including one `danger`.
- The components take no `className`. Their look comes only from tokens, so change a token rather than overriding a component.

## Accessibility

- Every text pair passes 4.5:1 in both themes, and `on-brand` passes on both gradient stops. Don't introduce lighter greys.
- `like` and `pass` are never the only signal: the stamps carry words, and the buttons carry glyphs and labels.
- Draw a 3px solid `focus` ring with a 2px offset on every focusable element.
- Make tap targets at least `size-tap`, and the round action buttons `size-action`.
- Name each landmark: the bottom nav is a `nav` labelled "Main", and its current tab carries `aria-current="page"`.
