# NoMatchScreen

The results view when nobody overlapped: the feeling first, the unattributed near misses, and a fresh deck.

- `ScreenHeader` with 🤏, "No perfect match this time." and, when there are near misses, the subtitle "You were close on these:" ("You didn't overlap on anything this time. Fresh deck?" when there are none; "Nothing grabbed you this time." solo). No Tide mark and no reveal: the mark is for matches only.
- Near misses are `PlaceResultRow`s without photos (or `ResultRow`s), then "One of you liked each of these." ("Some of you liked each of these." in groups) in `body-sm` `ink-muted`. Never who.
- "Swipe again" is the one primary (cobalt) button; "Save to My Plans" is secondary.
