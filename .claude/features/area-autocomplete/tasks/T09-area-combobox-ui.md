# T09: Area combobox on the create form

Feature: area-autocomplete
Status: done
Model: sonnet
Depends on: T03, T06, T07, T08
Parallel group: F
Covers: AT1, AT5, AT10, AT12, AT16, AT19, AT20, AT21, AT22, AT23, AT24 (UI parts; manual M1–M8)

## Goal
The "Where?" field on `/` becomes an accessible combobox that shows up to 5 suggestions with the Google Maps logo, fills the field on a pick and posts a hidden `placeId`. Without JavaScript it stays the plain field.

## Context to read first
- `CLAUDE.md`: *Design system* (tokens only, no `dark:`, global focus ring, components have no `className` prop, `<img>` not `next/image`), *A module that sets an `on*={…}` prop must be `"use client"`*, *Guard rapid client input with refs*, *Navigated-away pages stay in the DOM*
- `src/app/create-form.tsx`, `src/app/create-copy.test.ts`
- `src/app/s/[code]/views/text-field.tsx` (`TextInput`)
- `src/app/s/[code]/views/google-maps-attribution.tsx` (`GoogleMapsLogo`)
- `src/app/s/[code]/views/pick-tile.tsx` (token classes for an on/off state, `border-transparent`)
- `src/lib/core/combobox.ts` (T03), `src/lib/core/area-suggest.ts` (T02), `src/lib/flows/area-suggest-client.ts` (T08)
- `src/app/design-system-scan.test.ts`, `src/app/client-handlers.test.ts`

## Design (copied from plan.md)
**`src/app/s/[code]/views/text-field.tsx`**: `TextInput` gains an optional `below?: ReactNode`. The `<input>` is wrapped in `<div className="relative w-full">` with `{below}` after the input. Label, help, error, `aria-describedby` and `aria-invalid` are unchanged.

**`src/app/use-area-suggestions.ts`** (`"use client"`): `export function useAreaSuggestions(disabled: boolean)`.
- `const [snapshot, setSnapshot] = useState<SuggestSnapshot>({ list: [], open: false, announcement: "", placeId: null })`; `const ref = useRef<AreaSuggester | null>(null)`.
- `useEffect(() => { const s = createAreaSuggester({ fetchSuggestions: makeSuggestFetch((...a) => fetch(...a)), setTimer: (fn, ms) => window.setTimeout(fn, ms), clearTimer: (h) => window.clearTimeout(h as number), onChange: setSnapshot }); ref.current = s; return () => { s.dispose(); ref.current = null; }; }, [])`.
- `useEffect(() => { ref.current?.setDisabled(disabled); }, [disabled])`.
- Returns `{ snapshot, input: (t) => ref.current?.input(t), select: (i) => ref.current?.select(i) ?? null, setOpen: (o) => ref.current?.setOpen(o) }`.

**`src/app/area-combobox.tsx`** (`"use client"`): `export function AreaCombobox(props: { id: string; name: string; label: string; placeholder: string; help: string; maxLength: number; value: string; onValueChange(v: string): void; disabled: boolean; error: string | null })`.
- `const { snapshot, input, select, setOpen } = useAreaSuggestions(disabled)`; `const { list, open, announcement, placeId } = snapshot`.
- Active option, reset whenever `list` changes, without a set-state-in-effect (the React hooks lint rule flags that):
  - `const [act, setAct] = useState<{ list: AreaSuggestion[]; index: number | null }>({ list, index: null })`;
  - `const active = act.list === list ? act.index : null`;
  - `setActive = (i: number | null) => setAct({ list, index: i })`.

  The controller emits a new `list` array on every list change, so a new list means no active option. `setActive(null)` also runs on every input.
- `choose(i)`: `const fill = select(i)`; if non-null, `onValueChange(fill)` and `setActive(null)`.
- Render `TextInput` with `id`, `name`, `label`, `placeholder`, `help`, `maxLength`, `value`, `disabled` and `error`, plus:
  - `autoComplete="off"`, `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded={open}`, `aria-controls={`${id}-listbox`}`;
  - `aria-activedescendant={open && active !== null ? `${id}-option-${active}` : undefined}`;
  - `onChange={(e) => { onValueChange(e.target.value); setActive(null); input(e.target.value); }}`;
  - `onKeyDown={(e) => { const r = comboKey({ open, active, count: list.length }, e.key); if (r.preventDefault) e.preventDefault(); setActive(r.active); if (r.open !== open) setOpen(r.open); if (r.select !== null) choose(r.select); }}`;
  - `onBlur={() => setOpen(false)}`;
  - `below` = the popup:
    ```
    <div hidden={!open} className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-md border-2 border-line-strong bg-surface-raised shadow-(--shadow-card)">
      <ul id={`${id}-listbox`} role="listbox" aria-label="Suggestions">
        {open && list.map((s, i) => (
          <li key={s.placeId} id={`${id}-option-${i}`} role="option" aria-selected={i === active}
            onMouseDown={(e) => e.preventDefault()} onClick={() => choose(i)}
            className={"flex min-h-12 cursor-pointer flex-col justify-center border-l-4 px-4 py-2 text-left " + (i === active ? "border-ink bg-surface-sunken" : "border-transparent")}>
            <span className="text-body text-ink">{s.main}</span>
            {s.secondary && <span className="text-body-sm text-ink-muted">{s.secondary}</span>}
          </li>
        ))}
      </ul>
      {open && <div className="border-t-2 border-line"><GoogleMapsLogo /></div>}
    </div>
    ```
- After the `TextInput`:
  - `{placeId && <input type="hidden" name="placeId" value={placeId} />}`;
  - an always-mounted `<p role="status" aria-live="polite" className="sr-only">{announcement}</p>`.
- No transition or animation classes. No spinner. No error copy for suggestion failures.

**`src/app/create-form.tsx`**: replace `<TextInput …/>` with `<AreaCombobox …/>`. Keep these literal props in this file: `id="area" name="area" label="Where?" placeholder="e.g. Koregaon Park, Pune" help="A city or neighbourhood, not your address." maxLength={60}`. Pass `value={area} onValueChange={setArea} disabled={pending} error={state.error}`. Drop the `TextInput` import and `autoComplete` here (the combobox sets it).

## Files
- Create: `src/app/area-combobox.tsx`, `src/app/use-area-suggestions.ts`, `src/app/area-combobox.test.ts`
- Modify: `src/app/create-form.tsx`, `src/app/s/[code]/views/text-field.tsx` (and `src/app/create-copy.test.ts` additions)

## Steps
1. Write the source tests below; see them fail.
2. Add `below` to `TextInput`, then the hook, then the combobox, then switch `CreateForm`.
3. `npm run check`, `npm test`, `npm run build`.
4. If you can run the dev server (`scripts/cloud-supabase.sh` in a cloud VM), run the parts of M1–M8 that need no key (M4, M5, M6 with the no-key state, M8 layout). Otherwise list all of M1–M8 as manual in *Notes* for the PR.

## Tests
File `src/app/area-combobox.test.ts` (source scan with `readFileSync` of `./area-combobox.tsx`, `./use-area-suggestions.ts` and `./create-form.tsx`):
- "AT21: ARIA combobox attributes": the combobox source contains `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded={open}`, `aria-controls=`, `aria-activedescendant=`, `role="listbox"`, `role="option"`, `aria-selected=`.
- "AT21: polite live region": contains `role="status"`, `aria-live="polite"` and `sr-only`.
- "AT20: keyboard via comboKey and focus kept on click": contains `comboKey(` and `onMouseDown={(e) => e.preventDefault()}`.
- "AT22: 48 px options and a non-colour marker": contains `min-h-12`, `border-l-4`, `border-ink` and `bg-surface-sunken`.
- "AT22/R20: no animation": contains none of `animate-`, `transition`, `duration-`.
- "AT23: logo only while open": matches `/\{open && \(?\s*<div[^>]*>\s*<GoogleMapsLogo \/>/` (whitespace-tolerant, so formatting doesn't break it).
- "R9: placeId only when picked": contains `{placeId && <input type="hidden" name="placeId"`.
- "client modules": both new files start with `"use client"`.
- "R26: the browser calls only our endpoint": the combobox and hook contain no `googleapis`, `maps.google`, `http://` or `https://`; the hook uses `makeSuggestFetch`.
- "R5: no location": none of the three files contains `geolocation`, `navigator.language` or `Intl.DateTimeFormat`.

In `src/app/create-copy.test.ts` (add):
- "AT24/AT19: the field is still the named area input": `create-form.tsx` contains `<AreaCombobox`, `id="area"` and `name="area"`; the existing label/placeholder/help/maxLength/no-`required` tests keep passing unchanged.

Existing suites must stay green: `design-system-scan.test.ts` and `design-tokens.test.ts` (AT22), `client-handlers.test.ts`, and `places-privacy.test.ts`.

Manual checks (dev server, local; list every one in the PR). M1–M3 and M7 need a real `GOOGLE_PLACES_API_KEY` in `.env.local`:
- **M1 (AT1, AT23):**
  1. Open `/` and type "Ko". No list.
  2. Type "re". After about 300 ms, up to 5 suggestions show, each with main and secondary text, with the Google Maps logo at the bottom.
  3. DevTools Network: exactly one `/area-suggestions` request, with no query string and an `x-area-text` request header.
- **M2 (AT9, AT28):** on that request, check the response headers include `Cache-Control: private, no-store`, the response JSON has only `main`, `secondary`, `placeId`, and the request has no cookie. No request goes to any Google host.
- **M3 (AT10, AT12):**
  1. Pick "Koregaon Park, Pune, …". The field shows the full text and focus stays in the field.
  2. Press Start. The share screen shows the area.
  3. Back on `/`, pick a suggestion, then delete one character. In the Elements panel there's no `input[name=placeId]`.
- **M4 (AT16):** with no key (unset it in `.env.local`, restart), type "Kore". No list, no spinner, no error. Press Start: a session is created (curated).
- **M5 (AT19):** disable JavaScript, load `/`, type "Pune" and press Start. The session is created.
- **M6 (AT20, AT21):**
  1. With the list open, Down and Up move the highlighted option and wrap.
  2. Enter selects without submitting. Enter with nothing highlighted submits.
  3. Escape closes the list and keeps the text. Tab closes it and moves to Start.
  4. With VoiceOver (macOS/iOS) or TalkBack, the field is announced as a combo box with collapsed/expanded state, options as options with selected state, and "5 suggestions available" when the list changes. No announcement when suggestions fail (no-key state).
- **M7 (AT5, live):** type "221B Baker Street" and "560001". No street or postal-code suggestion shows (an area result for the same text is fine). Type "Springfield": several areas with different secondary text.
- **M8 (AT22):** in light and dark themes, at 375 px wide:
  - each option is at least 48 px high (DevTools box model);
  - the active option shows the left bar and the sunken background;
  - the input shows the global focus ring;
  - with "Reduce motion" on, nothing animates.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` green (including the new and existing scan suites); `npm run build` passes
- [ ] Manual checks M1–M8 run or listed for the PR in *Notes*
- [ ] One commit on the feature branch: `T09: Area combobox on the create form`
- [ ] This file's `Status:` is `done` (or `blocked` with the reason below)

## Out of scope
- Any change to the help text or copy (R22, D5). The design-system snapshot (A3: no combobox in it; nothing to refresh). "Swipe again" (A4). CLAUDE.md (T10).

## Notes / blocked reason
Done as designed, no deviations. Files touched: the listed ones only. `AreaCombobox` spreads the remaining props (name, label, placeholder, help, maxLength, value, error) into `TextInput`.
Manual checks M1-M8 NOT RUN (cloud session cannot show the app; M1-M3 and M7 also need a real `GOOGLE_PLACES_API_KEY`). List all of M1-M8 in the PR for the user.
