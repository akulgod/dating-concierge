# ResultsScreen

The results view when there's a match: the match reveal, the matches, and the next steps.

- `ScreenHeader` with `mark="match"` plays the one reveal. The title is "You both said yes to:" for a pair, "Your group said yes to:" for 3 to 6, "Your picks" solo.
- Matches only: `PlaceResultRow`s with photos and `ResultRow`s. No near misses on this screen, and no counts, names or marks for unanimous matches.
- No primary button: "Save to My Plans" and "Start a new one" are both `secondary`, so the matches stay the loudest thing on the screen.
- The no-match state is `NoMatchScreen`.
