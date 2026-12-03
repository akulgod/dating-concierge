# LinkBox

The session link and the buttons to send it, on the share screen.

**You provide:** `url` (null until the browser knows its origin; the box keeps its height meanwhile) and optional `shareText` for the share sheet.

- The link sits in a `surface-sunken` well (`radius-md`, `space-4` padding) in `body-sm`. Tapping it selects it all.
- "Copy link" changes to "Copied!" for 2 seconds. If the clipboard fails, a status line says "Couldn't copy; select the link instead."
- "Share" appears only where the browser has a share sheet.
- Both are `secondary` Buttons. The screen's primary button ("Start swiping") goes below the box.
