# LinkBox

The session link and the buttons to send it, on the share screen.

**You provide:** `url` (null until the browser knows its origin; the box keeps its height meanwhile). `shareText` changes the share-sheet message.

- The link sits in a `surface-sunken` well in `body-sm` type. Tapping it selects it all, so people can copy it by hand.
- "Copy link" changes to "Copied!" for 2 seconds. If the clipboard fails, it says "Couldn't copy; select the link instead."
- "Share" appears only where the browser has a native share sheet.
- Both buttons are `secondary`. Put the screen's primary button ("Start swiping") below the box.
