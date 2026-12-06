# TextField

A labelled text box with an optional help line, such as "Anything specific? (optional)" on the picks screen.

**You provide:** `id`, `label`, `value` and `onChange` (keep it controlled, so a failed submit doesn't wipe it), plus `help`, `placeholder`, `maxLength`, `rows`, `type`, `autoComplete` and `disabled` as needed. It's a `<textarea>` by default; `multiline={false}` gives one line.

- The label is `row-title` above the box; the help line is `body-sm` `ink-muted` below it, linked with `aria-describedby`.
- The box is `surface-raised` with a 1.5px `line-strong` border, its text `body` `ink`, its placeholder `ink-muted`. One line is a pill; a textarea is `radius-md`.
- On focus the border turns `ink` and the global 3px `focus` ring appears outside it.
- Mark optional fields "(optional)" in the label; never an asterisk on required ones.
- Errors go below the form in `danger` text with `role="alert"`, never inside the field.
- A password field is the one-line field with `type="password"`: same style, no show-password toggle.
