# GoogleMapsLogo

Google's own Google Maps logo, which every ok place card must show. It's Google's artwork, not ours: show it exactly as supplied.

**You provide:** `variant`: "outlined" when it sits over a photo, "plain" on a plain surface. The component picks the light or dark file itself.

- **Files** (in `assets/google-maps/`, unmodified from Google's attribution assets zip; see its `README.md`):

  | Variant | Light theme | Dark theme |
  |---|---|---|
  | outlined (over a photo) | `GoogleMaps_Logo_WithLightOutline.svg` | `GoogleMaps_Logo_WithDarkOutline.svg` |
  | plain (on `surface-raised`) | `GoogleMaps_Logo_Gray.svg` | `GoogleMaps_Logo_White.svg` |

  The dark file is chosen with `prefers-color-scheme: dark` (a `<picture>` with a dark `<source>`), like every other dark value. The plain grey is the same #5E5E5E as the `attribution` token: 6.5:1 on `surface-raised` in light, and white 17.0:1 in dark.
- **Size:** the logo is 18px tall, within Google's 16–19px. The plain file is 98×18, so show it at 18px high. The outlined file is 105×22 because the outline adds 2px on each side, so show it at 22px high: the logo inside it is then 18px. Keep the aspect ratio (set the height, let the width follow).
- **Clear space:** at least 10px left, right and top, and 5px below, with nothing else drawn there. The component's wrapper carries this padding, so place the wrapper, not the image. These are Google's fixed values, outside our spacing scale.
- **Label:** `alt="Google Maps"`. Never translate it.
- **Never** recolour, crop, redraw, rotate, add a shadow, change its opacity or animate it, and never use any other Google logo file or a Google-hosted one.
- Place cards only. Result rows use `GoogleMapsText`. Loading and couldn't-load cards show no logo.
