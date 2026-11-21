# GoogleLink

Every link that leaves for Google: "Open in Google Maps", the photo author's profile and "View photo".

**You provide:** `href` (a Google URL from our server, never one built from the session) and the link text (`children`).

- It opens in a new tab, with no referrer and no opener (`target="_blank"`, `rel="noopener noreferrer"`, `referrerPolicy="no-referrer"`), so Google never sees the session link.
- It takes the type and colour of the text around it and adds an underline. It's the only underlined text in the app, so it reads as a link without a new colour.
- On a card, it stops pointer-down from reaching the deck, so tapping it never starts a drag or a swipe.
- Copy: "Open in Google Maps" and "View photo". The author's link text is their name.
