# Google Maps logo files

Google's official Google Maps attribution logos, copied **unmodified** (byte for byte) from Google's attribution assets zip. They're Google's trademark, not ours, and not under any open licence: we use them only because Google's Places API policies require the logo on Places content shown without a map.

- **Source:** https://developers.google.com/static/maps/documentation/images/Google_Maps_Attribution_Assets.zip (the "Download the Google Maps attribution assets" button on https://developers.google.com/maps/documentation/places/web-service/policies). Downloaded 2026-11-21: 91,462 bytes, SHA-256 `899e2ada2969330debb94adf6ec44290ee528fcec55ac18683485259e1bf82e8`.
- **Checked:** each SVG holds only `svg`, `g`, `path`, `polygon` and `rect` elements, with no script, event handler, link or external reference.

| File | Path in the zip | Use | Size | SHA-256 |
|---|---|---|---|---|
| `GoogleMaps_Logo_WithLightOutline.svg` | `Google_Maps_Attribution_Assets/GoogleMaps_Logo_WithLightOutline/` | Unused for now (cards use the plain logo, 2026-11-21) | 105×22 (logo 98×18 inside a 2px outline) | `16751302519e08d2cdfe3b693c78e1a288a7dc85cc17218bdc971bbdcf427cbe` |
| `GoogleMaps_Logo_WithDarkOutline.svg` | `Google_Maps_Attribution_Assets/GoogleMaps_Logo_WithDarkOutline/` | Unused for now (cards use the plain logo, 2026-11-21) | 105×22 | `1974830500ca480c8c81daf95b049441927f18061fff040be607467c6b42bc39` |
| `GoogleMaps_Logo_Gray.svg` | `Google_Maps_Attribution_Assets/GoogleMaps_Logo_Gray/` | Plain, light theme: on `surface-raised` (#5E5E5E, 6.5:1) | 98×18 | `99a08b570afce8ce830d26aeb93ba287f6ad67387e6219fe381234ad7e4016b5` |
| `GoogleMaps_Logo_White.svg` | `Google_Maps_Attribution_Assets/GoogleMaps_Logo_White/` | Plain, dark theme: on `surface-raised` (white, 17.0:1) | 98×18 | `727012e157bc115222e717325d3fb70a3cd1e6ba2407cd320e489285543503ec` |

Not copied: `GoogleMaps_Logo_DarkGray.svg` (#1F1F1F, the other allowed light colour; we use grey to match the `attribution` token), every PNG (1x, 2x and 4x of the same five variants; SVG is preferred), and the zip's `.DS_Store` and `__MACOSX` files.

## Usage rules (Google's, from the policies page)

- **Unmodified:** never recolour, crop, redraw, rotate, re-export or optimise the files, and keep the aspect ratio. The app copies the two plain files byte for byte to `public/google-maps/` (T16b), and a test compares the bytes.
- **Height 16–19px.** We show the logo at 18px: the plain files at 18px high.
- **Clear space:** at least 10px left, right and top, and at least 5px below.
- **Variant:** outlined over a photo (a busy background), plain on a plain surface. We use plain only: the logo never sits over a photo. Keep accessible contrast with the background.
- **Accessible label** "Google Maps" (`alt="Google Maps"`).
- **Near the Google content:** at the top or bottom inside the same card as the content it credits (see `components/PlaceCard.md`). Result rows use the text "Google Maps" instead (`components/GoogleMapsText.md`).
- **Self-hosted only:** serve them from our own origin. Never hotlink a Google-hosted logo.
