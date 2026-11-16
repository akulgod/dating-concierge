# T16b: Attribution token, Google Maps logo, photo and credit parts (UI)

Feature: real-places
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01b (logo download location, hosts); **precondition:** the user has committed the refreshed design snapshot (R41b, D16) with the place card (and its couldn't-load state), the place result row, the **attribution colour token** in `tokens.json`, and the **Google Maps logo files**. If any is missing, set `Status: blocked` ("waiting for design snapshot") and stop. **Run this task right after the snapshot commit**: until it lands, `src/app/design-tokens.test.ts` fails on the new token.
Parallel group: B (with T02, T03, T06 if they haven't run; disjoint files)
Covers: AT33 (no Google-hosted assets), AT36 (link rel), AT49 (commit order), AT56 (logo, text and credit form); R26, R28, R47

## Goal
The shared building blocks every place card and row uses, ported from the snapshot: the attribution colour token in `globals.css`, the official logo files self-hosted under `public/google-maps/`, and four small components: `PlacePhoto`, `GoogleMapsLogo`, `GoogleMapsText`, `PhotoCredit`, plus `GoogleLink` for every link to Google. No screen uses them yet (T17, T18).

## Context to read first
- `CLAUDE.md` → *Design system* (tokens only; shadows outside `@theme`; components own their classes, no `className` prop; never load `bundle.*`; global focus ring)
- `.claude/features/design-system/reference/` → `tokens.json` (the new attribution token), `brand-book.md`, the place card and place result row component docs, the logo files
- `.claude/features/real-places/spec.md`: R26, R28, R47, *Proposed copy* (Card, Result row)
- `.claude/features/real-places/plan.md` → *UI* (Shared place parts, `PlacePhoto`, `GoogleLink`, Attribution form)
- `.claude/features/real-places/tasks/T01b-verify-details-avatars-logo.md` → *Hand-off* (logo variants and files)
- `src/app/globals.css`, `src/app/design-tokens.test.ts`, `src/app/design-system-scan.test.ts`, `src/app/s/[code]/views/activity-card.tsx` (`categoryArt`), `views/picks-copy.test.ts` (source-test style)

## Design (copied from plan.md)
- **Token:** add the snapshot's attribution colour to `src/app/globals.css`: the light value in `@theme static` and the dark value in `@media (prefers-color-scheme: dark) { :root { … } }`, as every other colour token. Expected name `--color-attribution` (Tailwind `text-attribution`); if the snapshot names it differently, use its name and record it in *Notes*. `design-tokens.test.ts` must pass.
- **Logo files:** copy the snapshot's official Google Maps logo files, **unmodified** (byte-identical), to `public/google-maps/`, named `google-maps-logo-outlined.<ext>` (for use over photos) and `google-maps-logo.<ext>` (plain surfaces), keeping the original extension. Record the source file names in *Notes*.
- **`src/app/s/[code]/views/google-maps-attribution.tsx`** (no `"use client"` needed except where noted; no `className` props; the caller owns no strings here because these strings are Google's required wording):
  ```tsx
  export function GoogleLink({ href, children }: { href: string; children: ReactNode }): JSX.Element;
  // "use client" island or plain <a>: target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer",
  // onPointerDown={(e) => e.stopPropagation()} so a tap never starts a swipe drag (R28)
  export function GoogleMapsLogo({ variant }: { variant: "outlined" | "plain" }): JSX.Element;
  // <span> wrapper with padding 10px left/right/top and 5px bottom (pt-2.5 px-2.5 pb-1.25 or the snapshot's equivalent)
  // around <img src="/google-maps/google-maps-logo-outlined.<ext>" | "/google-maps/google-maps-logo.<ext>"
  //   alt="Google Maps" height={18} decoding="async" className="h-[18px] w-auto" />  (16–19 px, R47 a)
  export function GoogleMapsText(): JSX.Element;
  // <span translate="no" className="whitespace-nowrap text-body-sm text-attribution">Google Maps</span>
  // (text-body-sm = 14 px, weight 400; never translated, wrapped or re-capitalised)
  export function PhotoCredit({ credit, viewUrl, showAvatar }: {
    credit: { name: string; profileUrl: string; avatarSrc: string | null }; viewUrl: string; showAvatar: boolean }): JSX.Element;
  // (structurally the same as core PlaceCredit, T05; declared inline so this task doesn't wait for T05)
  // [avatar <img src={credit.avatarSrc} alt="" width={20} height={20} referrerPolicy="no-referrer" className="rounded-…"/> when showAvatar && avatarSrc]
  // "Photo: " + <GoogleLink href={credit.profileUrl}>{credit.name}</GoogleLink> · <GoogleLink href={viewUrl}>View photo</GoogleLink>
  ```
  Text classes use tokens only (`text-body-sm`, `text-ink-muted`, `text-attribution`). Add the `{/* eslint-disable-next-line @next/next/no-img-element -- self-hosted logo / our own gated photo route; next/image would fetch and cache server-side */}` comment above each `<img>`.
- **`src/app/s/[code]/views/place-photo.tsx`** (`"use client"`):
  ```tsx
  export function PlacePhoto({ src, emoji, art, size }: { src: string | null; emoji: string; art: string; size: "card" | "row" }): JSX.Element;
  ```
  A plain `<img src={src} alt="" referrerPolicy="no-referrer" decoding="async" …>`; `onError` → local state `failed` → render `emoji` on its `categoryArt(art)` tile instead; `src === null` → the tile directly. `size="card"` fills the card's art area (snapshot); `size="row"` is the row's 56 px tile (`size-14`, as today's result rows). **Never `next/image`**, never a Google URL.
- No component imports `src/lib/places/*` or any db module.

## Files
- Modify: `src/app/globals.css`
- Create: `public/google-maps/google-maps-logo-outlined.<ext>`, `public/google-maps/google-maps-logo.<ext>` (copied, not edited)
- Create: `src/app/s/[code]/views/google-maps-attribution.tsx`, `src/app/s/[code]/views/place-photo.tsx`, `src/app/s/[code]/views/google-maps-attribution.test.ts`

## Steps
1. Confirm the snapshot precondition. Note the token name and logo file names. Write the source test; see it fail.
2. Port the token, copy the logos, implement the components.
3. **Manual** (temporary, not committed): render `GoogleMapsLogo` both variants, `GoogleMapsText` and `PhotoCredit` on a scratch page or in the browser devtools of the dev server, in light and dark → the logo is 18 px high with the clear space, the text reads "Google Maps" in the attribution colour with ≥ 4.5:1 contrast against `surface-sunken` and `surface-raised` (check with the devtools contrast picker), and no request goes to any Google host.
4. `npm test` (including `design-tokens.test.ts` and `design-system-scan.test.ts`), `npm run check`, `npm run build`.

## Tests
`src/app/s/[code]/views/google-maps-attribution.test.ts` (source test, reads files like `picks-copy.test.ts`):
- "AT56: logo files are self-hosted and unmodified": both `public/google-maps/` files exist and are byte-identical to the snapshot's logo files (compare `readFileSync` buffers; the snapshot paths are constants in the test).
- "AT56: logo markup": `google-maps-attribution.tsx` contains `alt="Google Maps"`, both `/google-maps/google-maps-logo-outlined.` and `/google-maps/google-maps-logo.`, and a height of 18 (`height={18}`); the wrapper has the clear-space classes.
- "AT56: text form": it contains `translate="no"`, `whitespace-nowrap`, `text-attribution` and the literal `>Google Maps<`.
- "AT56: photo credit": it contains `Photo: ` and `View photo`, and `PhotoCredit` renders the avatar only behind `showAvatar`.
- "AT36/R28: every Google link has no referrer": every `<a` in `google-maps-attribution.tsx` has `target="_blank"`, `rel="noopener noreferrer"` and `referrerPolicy="no-referrer"`, and `onPointerDown` stops propagation.
- "R26/AT33: no next/image or Google host": neither component file imports `next/image` or contains `googleusercontent`, `googleapis`, `gstatic` or `http`.
- "PlacePhoto falls back": `place-photo.tsx` contains `onError`, `referrerPolicy="no-referrer"` and `categoryArt(`.
- Existing `design-tokens.test.ts` (token parity, now including the attribution token) and `design-system-scan.test.ts` (no hex in components) pass.

**Manual:** step 3 (PR, M5/M6).

## Done when
- [ ] The design-snapshot commit precedes this task's commit (`git log --oneline -- .claude/features/design-system/reference/`)
- [ ] `npm run check` passes
- [ ] `npm test` passes (including `design-tokens.test.ts`, `design-system-scan.test.ts`)
- [ ] `npm run build` passes
- [ ] One commit on the feature branch: `T16b: attribution token, Google Maps logo, photo and credit parts (UI)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The place card (T17) and result rows (T18). Editing the snapshot (the user owns it).

## Notes / blocked reason
