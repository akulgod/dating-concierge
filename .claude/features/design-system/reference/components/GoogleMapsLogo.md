# GoogleMapsLogo

Google's own Google Maps logo, which every ok place card must show. It's Google's artwork: show it exactly as supplied.

**You provide:** nothing. The component shows the right file for the theme.

- **Files:** `GoogleMaps_Logo_Gray.svg` in light, `GoogleMaps_Logo_White.svg` in dark, unmodified from Google's attribution assets. In the app, a `<picture>` with a `prefers-color-scheme: dark` source; here, the theme attribute. The grey is #5E5E5E (6.48:1 on `surface-raised` in light); white is 17.1:1 in dark.
- **Size:** 18px tall (Google allows 16–19px), width following (98 × 18).
- **Clear space:** at least 10px left, right and top and 5px below. The wrapper carries it and is pulled 10px left so the logo lines up with the card text. Google's fixed values, outside our scale.
- **Label:** `alt="Google Maps"`, never translated.
- **Never** recolour, crop, redraw, rotate, shadow, fade, animate or put glass over it, and never use a Google-hosted file.
- Place cards only, at the bottom of the body. Rows use `GoogleMapsText`. Loading and couldn't-load cards show no logo.
