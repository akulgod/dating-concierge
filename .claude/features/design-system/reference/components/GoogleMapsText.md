# GoogleMapsText

The words "Google Maps", Google's required credit where the logo doesn't fit: every ok place result row.

**You provide:** nothing. The text is fixed, so this is the one component that owns its string.

- It reads exactly "Google Maps": never translated (`translate="no"`), wrapped (`white-space: nowrap`) or re-capitalised.
- It's `body-sm` (14px, weight 400) in the `attribution` colour: #5E5E5E in light (5.6:1 on `surface-sunken`) and white in dark (15.5:1). Google allows only those colours (or #1F1F1F), which is why it isn't `ink-muted`.
- Use it on its own line at the end of the row's text, inside the row.
- Never show it in a couldn't-load row, and never use the `attribution` colour for anything else.
