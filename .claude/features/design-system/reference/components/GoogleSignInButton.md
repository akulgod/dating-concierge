# GoogleSignInButton

The "Continue with Google" button on the account sign-in screen. Its look is Google's, not ours: Google's "Sign in with Google" branding guidelines set its colours, logo and padding, and following them is required for Google's app verification. Source: https://developers.google.com/identity/branding-guidelines (*Create a custom Sign in with Google Button*, read 2026-11-22; the page says "Last updated 2026-07-07 UTC"). The logo and its rules are in `assets/google/README.md`.

**You provide:** nothing. The label "Continue with Google" is fixed, like the place-card copy. The component is a plain form `POST` to the sign-in route (a submit `<button>`).

- **When to use it:** the account sign-in screen only, once. It's the only control in the app in Google's colours (see *Accounts* in `brand-book.md`).
- **Label:** "Continue with Google", exactly, never translated or re-cased. It's one of Google's three recommended texts: "we recommend the call-to-action text "Sign in with Google", "Sign up with Google", or "Continue with Google"". It must be clear that people sign in to our app with Google, "not signing up or registering for a Google Account on your app".
- **Shape:** a pill (`radius-pill`), matching `Button`. Google offers both: "Shape : Rectangular, Pill".
- **Size:** full width in the column, like `Button`, at least 48px tall (`min-h-12`, our `size-tap`). Google's button is 40px tall, and the guidelines allow "You can scale the button as needed for different devices and screen sizes, but you must preserve the aspect ratio so that the Google logo is not stretched." Only the boundary grows: the G stays at Google's fixed 20px ("you can't change the size or color of the Google "G" logo").
- **Logo:** `assets/google/g-logo.png`, unmodified, 20px wide with its height following (200×204, so 20.4px). Never stretch, recolour, crop or swap it. `alt=""`, because the text already names Google.
- **Padding (Google's "Android & Web" values):** "12px left padding before the Google logo, 10px right padding after the Google logo and 12px right padding after the Sign in with Google text". So: a 10px gap between the G and the label, and at least 12px from the edge to the G and from the label to the edge. On our full-width pill the G and label sit together as one centred group (Google's configurator offers this as its "center logo" option), so the G never sits in the pill's curve. These are Google's fixed values, outside our spacing scale.
- **Colours** (tokens; each comes from the guidelines' *Color* table, "The default state of the buttons"):

  | Role | Token | Light (Google "Light") | Dark (Google "Dark") |
  |---|---|---|---|
  | Fill | `google-fill` | #FFFFFF ("Fill: #FFFFFF") | #131314 ("Fill: #131314") |
  | Border | `google-stroke` | #747775 ("Stroke: #747775 \| 1px \| inside") | #8E918F ("Stroke: #8E918F \| 1px \| inside") |
  | Label | `google-text` | #1F1F1F ("Font: #1F1F1F") | #E3E3E3 ("Font: #E3E3E3") |

  The border is 1px and inside the button's box (`border` with `box-sizing: border-box`, as Tailwind does by default). Google's third theme, Neutral (#F2F2F2, no stroke), isn't used.
- **Light and dark:** the button follows `prefers-color-scheme` through the three tokens, like every other control, so the component itself has no theme logic. Google's guidelines ask for this: "Do: Choose the button in the right color mode for accessibility and equal prominence." Contrast: label 16.5:1 (light) and 14.5:1 (dark) on the fill; border 4.4:1 on `surface` in light and 5.9:1 in dark. The dark fill is almost our dark `surface` (1.0:1), so in dark mode the border is what outlines the button, as in Google's own dark button.
- **Font:** the guidelines say "The button font is Google Sans Medium" ("Font: … | Google Sans Medium | 14/20"). They say nothing about substitutes, neither allowing nor forbidding them, and Google's own HTML configurator falls back to `font-family: 'Roboto', arial, sans-serif` at weight 500. The app never loads a third-party font at runtime (CLAUDE.md), and adding a second family is outside this snapshot. **Decision:** the label uses our `sans` family (Bricolage Grotesque) at `button` (19px/24px, weight 700), like every `Button` label, in `google-text`. If Google's verification review objects, the fallback is to self-host Google Sans through `next/font/google` (it's in Next's font list) for this label only. That needs the user's OK.
- **Prominence:** "The Sign in with Google button should be displayed at least as prominently as other third party sign-in options. For example, buttons should be approximately the same size and have similar visual weight." It's full width and as tall as the password form's "Sign in" button, so this holds.
- **Pressed:** scales to 0.95, like `Button`. Google doesn't specify a pressed scale. Its configurator draws a 12% overlay on press, which we leave out, since the scale already shows the press. There's no hover style, as with `Button`.
- **Disabled and pending:** never. It's a plain form POST that navigates away to Google, so it never shows "…" or a spinner and is never disabled. On preview builds the screen doesn't render the button at all (spec R40).
- **Focus:** the global 3px `focus` ring with a 2px offset. No per-component focus style.
- **Don't** (quoted from the guidelines, *Incorrect button design*):
  - "Use the Google icon or logo by itself without the button boundary and without text to indicate the user action."
  - "Use monochrome versions of the Google "G" for the button."
  - "Put the standard color Google "G" icon on a colored background other than light, dark, or neutral." So no brand gradient, `surface-sunken` or tinted fill behind it.
  - "Create your own icon for the button or use an outdated Google "G" for the button."
  - "Use the term "Google" by itself in the button to represent the action of Sign in with Google."
  - Ours: don't load the logo or a font from Google, don't add a shadow or gradient, and don't reuse `google-*` tokens or the G anywhere else.
