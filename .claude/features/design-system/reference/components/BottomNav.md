# BottomNav

The app shell's tab bar: a floating glass capsule with four tabs, **Plans**, **Friends**, **Interests** and **Account**. A quiet way between the app's four areas, never the thing the screen wants you to do.

**You provide:** `label` (the landmark's name, "Main"), `items` (each tab's `href`, `label` and `icon`: "plans", "friends", "interests" or "account", in that order) and `current` (the `href` of the screen you're on). The caller owns every string; the component owns only the icons.

- **Where:** only on Plans (`/`), Friends & groups (`/account/profiles`), My interests (`/account/interests`) and My account (`/account`), in every state of those screens. Never on a session screen (`/s/<code>`, any view) and never while setup is open.
- **Anatomy:** a capsule (`radius-pill`) on `glass` with `blur-glass` and `shadow-float`, inset `space-3` from the screen's sides and bottom (plus the safe-area inset), at most `size-column` wide, `space-2` inner padding. Four equal tabs, no gap. Each tab is a 24px icon on a 56 × 32 pill above its `caption` label, `space-1` apart, at least 54px tall.
- **Icons:** inline SVG on a 24 × 24 grid, 2px stroke, round caps and joins, `currentColor`: a die (Plans), two people (Friends), a four-pointed sparkle (Interests), a head and shoulders (Account). Filled solid on the current tab (the die's pips cut out in `surface-sunken`). `aria-hidden`; the label names the tab.
- **States:** default `ink-muted`; current `ink`, filled icon on a `surface-sunken` pill, `aria-current="page"`; hover (hover-capable pointers) `ink`; pressed, the icon pill shrinks to 0.94 on `ease-spring`; focus, the global ring around the whole tab.
- **Never** `brand`, the gradient or `focus` colours. No badge, dot, count, avatar or name; it looks identical signed in, signed out and to someone who has never had an account.
- **Layout:** `position: sticky; bottom: 0` as the last element of a page at least `100dvh` tall, so content scrolls behind the glass and the capsule never covers the end of the page. Never `position: fixed`. At 320px each tab is about 70px wide and every label fits on one line; at 200% text zoom labels wrap and the capsule grows.
- **Links:** plain `<a href>` to exactly those four paths, no query or fragment, rendered with `prefetch={false}` in the app. It never reads the sign-in or any cookie and sends no analytics.
- Reduced transparency: the capsule is solid `surface-raised`. Reduced motion: no press scale.
- **Phones only:** below `breakpoint-desktop`. At desktop width the same nav shows as `TopNav` (same props, tabs and rules, at the top), and this capsule is hidden with `display: none`, so there's only ever one "Main" landmark.
