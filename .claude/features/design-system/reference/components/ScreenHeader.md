# ScreenHeader

The top of a screen: one optional emoji, a title and an optional line under it.

**You provide:** `title`, plus `emoji`, `subtitle`, `size` and `level` if needed.

- `size="hero"` uses `display` type. Use it only on the landing page, and later on a live "It's a match!" reveal. Every other screen uses the default `title` size, including the results screen ("You both said yes to:").
- Use at most one emoji per screen, and only when it adds feeling: 🎲 landing, 💌 share, ✨ picks, ⏳ waiting, 🎉 match, 🤏 near miss.
- The subtitle is `body` in `ink-muted`, one short sentence.
- Name the feeling first: "No perfect match this time.", not "0 matches found."
