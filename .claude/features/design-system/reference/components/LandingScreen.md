# LandingScreen

The Plans screen (`/`) as a whole: the morphing Tide mark, the hero question, one cobalt "Start" and the floating nav.

- `ScreenHeader` (`size="hero"`, `mark="landing"`), then the primary `Button` and the "My Plans" text link at the bottom of the column, then `BottomNav` with Plans current.
- The mark is the only motion on the screen, and the button the only cobalt.

## Desktop

At `breakpoint-desktop` and wider, with setup closed. Two columns, `size-page` wide in all, centred under `TopNav` (Plans current), vertically centred on each other.

- **Start column: the hero.** Exactly the phone hero at `size-column` width: the morphing Tide mark, "Can't decide what to do?" in `display` (48px at this width), "Swipe it out." as the subtitle, then, `space-8` below, the primary "Start" and the "My Plans" text link under it. Centred text, as on the phone. "Start" stays the screen's only cobalt and only primary button.
- **End column: the explainer.** Desktop only (never rendered visible below the breakpoint). A section labelled by its heading:
  - "How it works" in `row-title` `ink`, left-aligned, as an `h2`.
  - `space-3` below, an ordered list of four step rows, `space-3` apart. Each row is built like a `ResultRow`: `surface-sunken`, `radius-md`, `space-3` padding, flat. In place of the art tile, a 56px `surface-raised` tile (`radius-tile`) holding the step number in `card-title` `ink`, `aria-hidden` (the list's own numbering is what's read out). `space-4` from the text: the step name in `row-title` `ink`, the line in `body-sm` `ink-muted`.
  - No emoji, art, mark, gradient, link or button in the explainer. It's copy, not controls.
- **Explainer copy** (true for pairs, groups and solo; never promises more privacy than the product gives):
  1. **Create** · "Say who's coming, when and where. Takes a minute."
  2. **Share** · "Send the link. Friends join in their browser, no app or account."
  3. **Swipe** · "Everyone swipes their own deck, in their own time."
  4. **Match** · "See what most of you said yes to. Nobody sees who swiped what."
- **Spacing:** the two columns sit `space-16` apart. The row starts `space-12` below the bar (`space-16` on tall windows, as on the phone). Nothing is pinned to the window bottom.
- **Reading order:** hero first (heading, subtitle, Start, My Plans), then the explainer. The phone reads the same, minus the explainer.
- **Start pressed:** the hero and the explainer both give way to the setup's first step, a normal column, and `TopNav` hides, exactly as the phone hides `BottomNav`. Closing the setup brings back both columns and the bar.
- **Motion:** the mark's slow morph stays the only motion. The explainer doesn't animate in.
