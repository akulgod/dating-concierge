# TextField

A labelled text box with an optional help line, such as "Anything specific? (optional)" on the picks screen.

**You provide:** `id`, `label`, and `value` and `onChange` (keep it controlled, so a failed submit doesn't wipe it). Also `help`, `placeholder`, `maxLength`, `rows` and `disabled` as needed. It's a `<textarea>` by default; pass `multiline={false}` for one line. The caller owns every string.

- The label is `row-title` above the box, and the help line is `body-sm` in `ink-muted` below it, linked with `aria-describedby`.
- The box is `surface-raised` with a 2px `line-strong` border and `radius-md`, and its text is `body` in `ink`. The placeholder is `ink-muted`.
- On focus, the border turns `ink` and the 3px `focus` ring appears outside it.
- Mark optional fields with "(optional)" in the label, never with an asterisk on required ones.
- Show errors below the form in `danger` text with `role="alert"`, not inside the field.
- A password field is the same one-line text input (`multiline={false}`) with `type="password"`, in the same style; nothing shows or hints at the password (`PasswordInput`, accounts T10).
