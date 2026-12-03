# ScreenHeader

The top of a screen: the Tide mark or one optional emoji, a title and an optional line under it.

**You provide:** `title`, plus `size`, `mark`, `emoji`, `subtitle` and `level` as needed.

- `size="hero"` sets the title in `display`, fluid from 36 to 48px. Only on the landing page and the match reveal. Every other screen uses `title`.
- `mark="landing"` draws the Tide mark (148px) above the title, slowly morphing. `mark="match"` draws it smaller (88px) and plays the match reveal once: the mark grows from 60% and the title rises 12px over `dur-reveal` on `ease-spring`. These are the only two places the mark appears.
- Otherwise, at most one `emoji` per screen, only where it adds feeling: 💌 share, ✨ picks, ⏳ waiting, 🤏 near miss.
- The subtitle is `body` in `ink-muted`, one short sentence. Name the feeling first: "No perfect match this time.", not "0 matches found."
- Centred, `text-wrap: balance`. With reduced motion the mark is still and the reveal doesn't play.
