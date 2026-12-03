# GoogleSignInButton

The "Continue with Google" button on the account sign-in screen. Its look is Google's, not Tide's: Google's "Sign in with Google" branding guidelines set its colours, logo and padding (https://developers.google.com/identity/branding-guidelines).

**You provide:** nothing. The label "Continue with Google" is fixed. It's a submit `<button>` for a plain form `POST` to the sign-in route.

- **Use:** the sign-in screen only, once. The only control in Google's colours.
- **Colours:** `google-fill`, `google-stroke` (1px, inside) and `google-text`, from Google's Light and Dark themes, following the theme like every other control. Never `glass`, the gradient, `surface-sunken` or a shadow behind it.
- **Shape and size:** a pill (Google allows Pill), full width and `size-button` (58px) tall, exactly as tall as the password form's primary "Sign in" Button, so neither way in looks second-best. Only the boundary grows; the G stays 20px.
- **Logo:** Google's standard-colour G (`g-logo.png`), unmodified, self-hosted, 20px wide, `alt=""`.
- **Padding (Google's fixed values, outside our scale):** at least 12px from each edge, 10px between the G and the label, the two centred as one group.
- **Label:** our `sans` (Figtree) in `button` type, like every Button. Google names Google Sans Medium; if Google's review objects, self-host Google Sans for this label only (needs the owner's OK).
- **Pressed:** 0.96 on `ease-spring`. No hover style. Never disabled or pending; it navigates away to Google.
- **Don't:** use the G alone, a monochrome G, the G on any colour but Google's fills, your own icon, or "Google" alone as the label.
