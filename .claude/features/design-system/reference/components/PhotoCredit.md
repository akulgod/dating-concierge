# PhotoCredit

The credit Google requires under every Google photo we show: who took it, and a link to it on Google Maps.

**You provide:** `credit` (the author's `name`, `profileUrl` and `avatarSrc`, our own avatar URL or null), `viewUrl` (the photo on Google Maps) and `showAvatar`.

- It reads "Photo: <name> · View photo", in `body-sm`, `ink-muted`, on one line that may wrap. The name is a `GoogleLink` to the author's profile, and "View photo" is a `GoogleLink` to `viewUrl`.
- **Card:** `showAvatar`. A 20px round avatar (`radius-pill`, `alt=""`) sits before "Photo:", `space-2` apart, when there is one. Without one, the text stands alone.
- **Row:** no avatar, for space. The name and both links stay.
- Show it only with a photo: no photo, no credit. Show the author's name exactly as Google gives it.
- The avatar comes from our own server, never Google's.
