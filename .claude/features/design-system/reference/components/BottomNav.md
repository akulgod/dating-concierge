# BottomNav

The app shell's tab bar: four tabs pinned to the bottom of the screen, **Plans**, **Friends**, **Interests** and **Account**. It's a quiet way between the app's four areas, never the thing the screen wants you to do.

**You provide:** `label` (the landmark's name, "Main"), `items` (each tab's `href`, `label` and `icon`, in order) and `current` (the `href` of the screen you're on). The caller owns every string. The component owns only the four icons.

- **When to use it:** only on Plans (`/`), Friends & groups (`/account/profiles`), My interests (`/account/interests`) and My account (`/account`), in every state those screens have (signed out, signed in, couldn't check, load failed, deleted). One per screen.
- **When not to:** never on a session screen (`/s/<code>`, every view: join, picks, waiting, swipe, done, results, full, expired, not found) and never while the setup flow is open, from "Start" to the create, or from Swipe again. A guest on a session link never sees it.

**Anatomy:**
- A bar on `surface-raised`, full viewport width, with a 1px `line` hairline along its top edge. No shadow: it sits on the page, it doesn't float above the deck.
- Inside, a row of four equal tabs, centred and at most `size-column` wide, with a `space-2` side gutter (narrower than the column's `space-6`, so four labels fit at 320px) and no gap between tabs.
- Each tab is a link: a 24px icon above its label, stacked and centred, `space-1` apart.
  - **Plans:** a die (a rounded square with three pips), echoing the landing page's 🎲.
  - **Friends:** two people, a head and shoulders in front on the left and a smaller one behind it, raised, on the right.
  - **Interests:** a four-pointed sparkle, echoing the picks screen's ✨. The tab says "Interests"; the screen it opens keeps its "My interests" title.
  - **Account:** a head and shoulders. The tab says "Account"; the screen it opens keeps its "My account" title.
- The icons are inline SVG line drawings on a 24 × 24 grid: 2px stroke, round caps and joins, drawn in `currentColor`, so they always take the label's colour. On the current tab the same shapes fill in solid (the die's pips cut out of it in `surface-sunken`; the two people stay apart, with a clear gap between the heads and between the bodies). They're decorative (`aria-hidden`); the label names the tab. No icon library, no icon font, nothing loaded.
- The label is `caption` (13px/18px, weight 600), one line, sentence case. Labels are always visible: never icon-only, never hidden on scroll.

**States:**

| State | Icon and label | Indicator |
|---|---|---|
| Default | `ink-muted` | none |
| Current page | `ink`, icon filled | a `surface-sunken` pill (`radius-pill`, 56 × 32) behind the icon |
| Hover (hover-capable pointers only) | `ink` | none |
| Pressed | unchanged | the tab's content shrinks to 0.95, like every button |
| Focus | unchanged | the global 3px `focus` ring with a 2px offset, around the whole tab (`radius-md` corners) |

- The current tab reads by shape, not colour alone: the filled icon and the pill, plus the darker colour, and `aria-current="page"` for screen readers. The pill is quiet on purpose (it's faint in dark mode), so the filled icon is the cue that carries it, like the ✓ on a selected `PickTile`.
- **Never the brand gradient, `brand` or `focus` colours in the nav.** The gradient belongs to the screen's one primary button, and a pink current tab would compete with it or look like a focus ring. The nav stays neutral so a glance at the bottom of the screen lands on "Start", not on a tab.
- Exactly one tab is current on each screen. If `current` matches no item, no tab is marked.
- There's no disabled, pending or loading state, and no badge, dot, count, avatar or name. The nav looks identical signed in, signed out and to someone who has never had an account.

**Light and dark:** everything comes from tokens, so the component has no theme logic. The bar is `surface-raised` (white in light, #211b18 in dark) with its `line` hairline, which is what keeps its edge in dark mode, where `surface-raised` is close to `surface`. The current pill is `surface-sunken` on `surface-raised`. Label and icon contrast on the bar: `ink` 13.8:1 or better and `ink-muted` 5.2:1 or better in both themes (the tokens' own guarantees).

**Layout:**
- Pinned to the bottom of the viewport with `position: sticky; bottom: 0` as the **last element of a full-height page** (the page is a column at least `100dvh` tall, its content grows to fill it, the nav comes after). While you scroll it stays at the bottom over the content; at the end of the page it sits in its own space below the last item. So it never covers content, whatever its height, with no padding to keep in sync. Don't use `position: fixed`, which needs a hard-coded clearance that breaks when text zoom makes the bar taller.
- **Safe area:** the bar's bottom padding is `space-2` plus `env(safe-area-inset-bottom)`, so the tabs clear a phone's home indicator and the bar's colour runs under it. The page needs `viewport-fit=cover` in its viewport meta for the inset to be non-zero.
- **Height:** 71px plus the safe-area inset (the 1px hairline, `space-2`, the 32px indicator row, `space-1`, the 18px label, `space-2`). Each tab is at least `size-tap` (48 × 48), and 76 × 54 at 320px wide.
- **Below the primary actions.** The page keeps its `space-12` bottom padding, so its primary button ("Start", "Save") stays at the bottom of the column, `space-12` above the nav, never inside or beside it.
- **Phone-first, no desktop variant.** On a wide screen the bar's background spans the viewport and the tabs stay in the centred column. No sidebar, no top bar, no hamburger.
- At 320px wide all four labels fit on one line ("Interests" is the longest, about 56px of a 76px tab). The bar's side gutter is `space-2` and the tabs have no gap, so each tab is 76px wide; keep labels to about this length. At 200% text zoom a label wraps at spaces (hyphenating a word only if it can't fit at all, so the page needs `lang="en"`), the bar grows to fit, and nothing is clipped, truncated or covered.

**Accessibility:**
- A `<nav>` landmark named by `aria-label` ("Main"), holding a list of four links in visual order, so screen readers announce "Main navigation, list, 4 items".
- The current tab has `aria-current="page"`. Nothing else differs in the markup.
- Each tab is a real link (`<a href>`), reached with Tab in label order and opened with Enter.
- Tap targets are at least `size-tap` (48 × 48), above the 44px minimum.
- Focus uses the global 3px `focus` ring with a 2px offset. No per-component focus style and no `outline: none`.
- The icons are `aria-hidden` with `focusable="false"`; the visible label is the accessible name, so there's no separate `aria-label` on the links.

**Motion:** the press scale (0.95, 120ms ease-out) is the only motion. The indicator doesn't slide between tabs, because each tab is a new page. With `prefers-reduced-motion`, the press scale is skipped.

**Rules:**
- **Plain links only.** Each tab goes to exactly `/`, `/account/profiles`, `/account/interests` or `/account`, with no query string, fragment or identifier.
- **It never reads the sign-in** or any cookie, header or stored data, and makes no request of its own. The current tab comes from the path the page already knows.
- **Never prefetch the account links.** In the app, render tabs with `prefetch={false}` (all four, for one rule), so viewing Plans never fetches `/account` and never triggers an account token refresh.
- No analytics events or props.
- No `className`. Change a token, not the nav.
