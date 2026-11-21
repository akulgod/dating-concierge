# GoogleMapsLogo

Google's own Google Maps logo, which every ok place card must show. It's Google's artwork, not ours: show it exactly as supplied.

**You provide:** nothing. The component picks the light or dark file itself.

- **Files** (in `assets/google-maps/`, unmodified from Google's attribution assets zip; see its `README.md`):

  | Variant | Light theme | Dark theme |
  |---|---|---|
  | plain (on `surface-raised`) | `GoogleMaps_Logo_Gray.svg` | `GoogleMaps_Logo_White.svg` |

  The dark file is chosen with `prefers-color-scheme: dark` (a `<picture>` with a dark `<source>`), like every other dark value. The outlined files (`GoogleMaps_Logo_WithLightOutline.svg`, `GoogleMaps_Logo_WithDarkOutline.svg`) stay in `assets/google-maps/` but are unused for now. The plain grey is the same #5E5E5E as the `attribution` token: 6.5:1 on `surface-raised` in light, and white 17.0:1 in dark.
- **Size:** the logo is 18px tall, within Google's 16–19px. The plain file is 98×18, so show it at 18px high. Keep the aspect ratio (set the height, let the width follow).
- **Clear space:** at least 10px left, right and top, and 5px below, with nothing else drawn there. The component's wrapper carries this padding, so place the wrapper, not the image. These are Google's fixed values, outside our spacing scale.
- **Label:** `alt="Google Maps"`. Never translate it.
- **Never** recolour, crop, redraw, rotate, add a shadow, change its opacity or animate it, and never use any other Google logo file or a Google-hosted one.
- Place cards only. Result rows use `GoogleMapsText`. Loading and couldn't-load cards show no logo.
