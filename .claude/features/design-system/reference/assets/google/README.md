# Google "G" logo files (Sign in with Google)

Google's official standard-colour "G" for the Sign in with Google button, copied **unmodified** (byte for byte). It's Google's trademark, not ours, and not under any open licence: we use it only on the Sign in with Google button, as Google's branding guidelines allow.

- **Guidelines:** https://developers.google.com/identity/branding-guidelines ("Sign in with Google branding guidelines", no redirect; the page says "Last updated 2026-07-07 UTC"). Read 2026-11-22, along with its markdown copy (`branding-guidelines.md.txt`) and the "Generate HTML Button Element" configurator frame it embeds.
- **Download bundle:** https://developers.google.com/static/identity/images/signin-assets.zip (the "Download Pre-Approved Brand Icons" link on the guidelines page). Downloaded 2026-11-22: 855,303 bytes, SHA-256 `ba884069e12093b06bcfd776915081254a7c95094b80d50be2c5dc6bac1c1da1`. It holds only whole buttons (Android + Web and iOS; Light, Dark and Neutral; Pill and Square; with and without text; PNG @1x to @4x and SVG), **no standalone G file**.
- **Checked:** the two SVGs hold only `svg`, `path`, `mask`, `g`, `clipPath`, `foreignObject` (one `div` with an inline `conic-gradient` style), `ellipse`, `filter`, `feFlood`, `feBlend`, `feGaussianBlur` and `defs`, with no script, event handler, link or external reference. The PNG's only metadata is XMP (CreatorTool Figma, resolution 288) and EXIF orientation.

| File | Source | Use | Size | SHA-256 |
|---|---|---|---|---|
| `g-logo.png` | https://developers.google.com/static/identity/images/g-logo.png, the "Google G icon" image the guidelines page shows under *Google logo in the "Sign in with Google" button* | **The button's logo, in both themes.** The G is the same in the light and dark buttons (compare the two SVGs below), so one file serves both. | 200×204 PNG, 33,661 bytes | `d1ce9c2af0b10a7333abc99bc706f9a6a199e5b65bf3e3009624f076b8638e6a` |
| `Theme=Light, Show text=No, Shape=Pill, Platform=Android+Web.svg` | the zip, `Android + Web/SVG/Light/` | Reference only, unused by the app: Google's light icon button (fill white, stroke #747775, the G 20×20 in a 40×40 pill) | 40×40 SVG, 10,790 bytes | `01485c12740ba7b0eecb07f74a83d46d9e328d496c8e610640e6a705590ac325` |
| `Theme=Dark, Show text=No, Shape=Pill, Platform=Android+Web.svg` | the zip, `Android + Web/SVG/Dark/` | Reference only, unused by the app: Google's dark icon button (fill #131314, stroke #8E918F, the same G drawn directly on the dark fill) | 40×40 SVG, 10,793 bytes | `8c31eec914c553c267055e7739a583ded02ef03cf49ef6b9b5f12a217fd5258d` |

Why the PNG and not an SVG: the bundle's SVGs draw the G's gradient with a `foreignObject` holding an HTML `div` with a CSS `conic-gradient` (a Figma export). Browsers don't reliably render `foreignObject` inside an SVG shown as an `<img>`, so the G could lose its colours. The PNG is Google's own standalone G, rasterised at 10× the 20px it's shown at, so it stays sharp on 2× and 3× screens.

Not copied: every other file in the zip (whole buttons with Google's own text, the Neutral theme, Square shapes, iOS, the PNG renders, `.DS_Store`). We draw the button ourselves and use only the G.

## Usage rules (Google's, quoted from the guidelines)

- **Standard colour, never changed:** "Regardless of the text, you can't change the size or color of the Google "G" logo. It must be the standard color version (the standard color gradient super G logo) and appear on a white background." And "The button must always include the standard color for the Google "G"."
- **Dark mode uses the same G:** "Do: Use the Google brand color for Google icon for dark, light, and neutral modes." "Don't: Use monochrome versions of the Google "G" for the button." Google's own dark buttons (the dark SVG above and the configurator) put the standard G straight on the #131314 fill. We follow those official dark assets, so "on a white background" is read as "on the light, dark or neutral button fill" (see `components/GoogleSignInButton.md`).
- **Allowed backgrounds only:** "Don't: Put the standard color Google "G" icon on a colored background other than light, dark, or neutral."
- **Size and padding fixed:** "Do: Stick with the Google "G" with fixed padding and size." The G is 20×20 in Google's buttons (the 40px-tall SVGs above; the configurator's `.gsi-material-button-icon` is 20px). "If you need to create your own custom size Google logo, start with any of the logo sizes included in the download bundle."
- **No stretching:** "You can scale the button as needed for different devices and screen sizes, but you must preserve the aspect ratio so that the Google logo is not stretched."
- **No home-made or outdated G:** "Don't: Create your own icon for the button or use an outdated Google "G" for the button."
- **Never the G alone without words:** "Don't: Use the Google icon or logo by itself without the button boundary and without text to indicate the user action."
- **Nothing beyond this:** "Use of Google brands in ways not expressly covered by this document is not allowed without prior written consent from Google."
- **Our rules on top:** never recolour, crop, redraw, re-export or optimise the file. The app copies `g-logo.png` byte for byte to `public/google/` (T10), and serves it from our own origin; never hotlink the Google-hosted copy (principle 6). `alt=""`: the button's text already says "Google", so the logo is decorative.
