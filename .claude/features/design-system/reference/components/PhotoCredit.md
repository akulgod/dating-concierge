# PhotoCredit

The credit Google requires under every Google photo: who took it, and a link to it on Google Maps.

**You provide:** `credit` (the author's `name`, `profileUrl` and `avatarSrc`, our own avatar URL or null), `viewUrl` and `showAvatar`.

- Reads "Photo: <name> · View photo" in `body-sm` `ink-muted`, wrapping if it must. The name links to the author's profile and "View photo" to the photo, both `GoogleLink`s.
- Cards: `showAvatar`, a 20px round avatar before "Photo:", `space-2` apart, when there is one. Rows: no avatar.
- Only with a photo: no photo, no credit. The author's name exactly as Google gives it. The avatar comes from our own server.
