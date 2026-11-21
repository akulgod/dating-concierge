# T16b: Attribution token, Google Maps logo, photo and credit parts (UI)

Feature: real-places
Status: done
Model: sonnet
Depends on: T01b (logo download location, hosts); **precondition:** the user has committed the refreshed design snapshot (R41b, D16; commit 6b2cc18 plus the 2026-11-21 logo-placement amendment, see plan.md *Snapshot amendment*) with the place card (and its couldn't-load state), the place result row, the **attribution colour token** in `tokens.json`, and the **Google Maps logo files** in `assets/google-maps/`. If any is missing, set `Status: blocked` ("waiting for design snapshot") and stop. **Run this task right after the snapshot commit**: until it lands, `src/app/design-tokens.test.ts` fails on the new token.
Parallel group: B (with T02, T03, T06 if they haven't run; disjoint files)
Covers: AT33 (no Google-hosted assets), AT36 (link rel), AT49 (commit order), AT56 (logo, text and credit form); R26, R28, R47

## Goal
The shared building blocks every place card and row uses, ported from the snapshot: the attribution colour token in `globals.css`, the two plain official logo files (light and dark) self-hosted under `public/google-maps/`, and four small components: `PlacePhoto`, `GoogleMapsLogo`, `GoogleMapsText`, `PhotoCredit`, plus `GoogleLink` for every link to Google. No screen uses them yet (T17, T18).

## Context to read first
- `CLAUDE.md` → *Design system* (tokens only; shadows outside `@theme`; components own their classes, no `className` prop; never load `bundle.*`; global focus ring)
- `.claude/features/design-system/reference/` → `tokens.json` (the new attribution token), `brand-book.md`, the place card and place result row component docs, the logo files
- `.claude/features/real-places/spec.md`: R26, R28, R47, *Proposed copy* (Card, Result row)
- `.claude/features/real-places/plan.md` → *UI* (Shared place parts, `PlacePhoto`, `GoogleLink`, Attribution form)
- `.claude/features/real-places/tasks/T01b-verify-details-avatars-logo.md` → *Hand-off* (logo variants and files)
- `src/app/globals.css`, `src/app/design-tokens.test.ts`, `src/app/design-system-scan.test.ts`, `src/app/s/[code]/views/activity-card.tsx` (`categoryArt`), `views/picks-copy.test.ts` (source-test style)

## Design (copied from plan.md)
- **Token:** add the snapshot's `attribution` colour (`tokens.json`: light `#5e5e5e`, dark `#ffffff`) to `src/app/globals.css` as `--color-attribution` (Tailwind `text-attribution`): the light value in `@theme static` and the dark value in `@media (prefers-color-scheme: dark) { :root { … } }`, as every other colour token.
- **Token count:** in `src/app/design-tokens.test.ts` (the "AT1: every colour and shadow token matches tokens.json" test, about line 146) change the hard-coded total from `toBe(28)` to `toBe(29)`. No other edit to that file.
- **Logo files (plain only; decided 2026-11-21):** every place card shows the **plain** logo at the bottom of the card body, never the outlined one. Copy exactly these two files, **unmodified** (byte-identical, same names), from `.claude/features/design-system/reference/assets/google-maps/` to `public/google-maps/`:
  - `GoogleMaps_Logo_Gray.svg` (light theme, 98×18)
  - `GoogleMaps_Logo_White.svg` (dark theme, 98×18)

  Do **not** copy `GoogleMaps_Logo_WithLightOutline.svg` / `GoogleMaps_Logo_WithDarkOutline.svg` (kept in the snapshot, unused for now). No variant prop: the component has one form.
- **`src/app/s/[code]/views/google-maps-attribution.tsx`** (no `"use client"` needed except where noted; no `className` props; the caller owns no strings here because these strings are Google's required wording):
  ```tsx
  export function GoogleLink({ href, children }: { href: string; children: ReactNode }): JSX.Element;
  // "use client" island or plain <a>: target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer",
  // onPointerDown={(e) => e.stopPropagation()} so a tap never starts a swipe drag (R28)
  export function GoogleMapsLogo(): JSX.Element;   // no props: plain logo only
  // <span className="inline-block px-2.5 pt-2.5 pb-1.25"> wrapper = Google's clear space (10px left/right/top, 5px bottom)
  //   <picture>
  //     <source srcSet="/google-maps/GoogleMaps_Logo_White.svg" media="(prefers-color-scheme: dark)" />
  //     <img src="/google-maps/GoogleMaps_Logo_Gray.svg" alt="Google Maps" width={98} height={18}
  //          decoding="async" className="block h-[18px] w-auto" />   (18 px, within 16–19 px, R47 a)
  //   </picture>
  // </span>
  // Never recolour, filter, change opacity or animate it.
  export function GoogleMapsText(): JSX.Element;
  // <span translate="no" className="whitespace-nowrap text-body-sm text-attribution">Google Maps</span>
  // (text-body-sm = 14 px, weight 400; never translated, wrapped or re-capitalised)
  export function PhotoCredit({ credit, viewUrl, showAvatar }: {
    credit: { name: string; profileUrl: string; avatarSrc: string | null }; viewUrl: string; showAvatar: boolean }): JSX.Element;
  // (structurally the same as core PlaceCredit, T05; declared inline so this task doesn't wait for T05)
  // [avatar <img src={credit.avatarSrc} alt="" width={20} height={20} referrerPolicy="no-referrer" className="size-5 rounded-pill"/> before "Photo:", gap-2 (space-2), when showAvatar && avatarSrc]
  // one text-body-sm text-ink-muted line that may wrap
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
- Create: `public/google-maps/GoogleMaps_Logo_Gray.svg`, `public/google-maps/GoogleMaps_Logo_White.svg` (copied byte for byte, not edited)
- Modify: `src/app/design-tokens.test.ts` (only the count `28` → `29`)
- Create: `src/app/s/[code]/views/google-maps-attribution.tsx`, `src/app/s/[code]/views/place-photo.tsx`, `src/app/s/[code]/views/google-maps-attribution.test.ts`

## Steps
1. Confirm the snapshot precondition (including the amendment: `components/PlaceCard.md` puts the plain logo at the bottom of the body on every ok card). Write the source test; see it fail.
2. Port the token, change the count to 29, copy the two logo files (`cp`, never re-save them), implement the components.
3. **Manual** (temporary, not committed): render `GoogleMapsLogo`, `GoogleMapsText` and `PhotoCredit` on a scratch page or in the browser devtools of the dev server, in light and dark → the logo is 18 px high with the clear space, grey (#5E5E5E) in light and white in dark (devtools: emulate `prefers-color-scheme`; the dark file is the one loaded), the text reads "Google Maps" in the attribution colour with ≥ 4.5:1 contrast against `surface-sunken` and `surface-raised` (check with the devtools contrast picker), and no request goes to any Google host.
4. `npm test` (including `design-tokens.test.ts` and `design-system-scan.test.ts`), `npm run check`, `npm run build`.

## Tests
`src/app/s/[code]/views/google-maps-attribution.test.ts` (source test, reads files like `picks-copy.test.ts`):
- "AT56: logo files are self-hosted and unmodified": `public/google-maps/GoogleMaps_Logo_Gray.svg` and `public/google-maps/GoogleMaps_Logo_White.svg` exist and are byte-identical to the same-named files in `.claude/features/design-system/reference/assets/google-maps/` (compare `readFileSync` buffers; both path pairs are constants in the test).
- "AT56: only the plain logo is shipped": `readdirSync("public/google-maps")` sorted equals `["GoogleMaps_Logo_Gray.svg", "GoogleMaps_Logo_White.svg"]`; `google-maps-attribution.tsx` doesn't contain `Outline` or `variant`.
- "AT56: logo markup": `google-maps-attribution.tsx` contains `alt="Google Maps"`, `<picture`, `<source`, `media="(prefers-color-scheme: dark)"`, `srcSet="/google-maps/GoogleMaps_Logo_White.svg"`, `src="/google-maps/GoogleMaps_Logo_Gray.svg"` and `height={18}`; the wrapper has `px-2.5`, `pt-2.5` and `pb-1.25`.
- "AT56: text form": it contains `translate="no"`, `whitespace-nowrap`, `text-attribution` and the literal `>Google Maps<`.
- "AT56: photo credit": it contains `Photo: ` and `View photo`, and `PhotoCredit` renders the avatar only behind `showAvatar`.
- "AT36/R28: every Google link has no referrer": every `<a` in `google-maps-attribution.tsx` has `target="_blank"`, `rel="noopener noreferrer"` and `referrerPolicy="no-referrer"`, and `onPointerDown` stops propagation.
- "R26/AT33: no next/image or Google host": neither component file imports `next/image` or contains `googleusercontent`, `googleapis`, `gstatic` or `http`.
- "PlacePhoto falls back": `place-photo.tsx` contains `onError`, `referrerPolicy="no-referrer"` and `categoryArt(`.
- Existing `design-tokens.test.ts` (token parity, now including the attribution token, total 29) and `design-system-scan.test.ts` (no hex in components) pass.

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
<!-- Re-planned 2026-11-21: plain logo only (Gray light / White dark via <picture>), original file names, token count 28 → 29. -->
Done. Deviation: the `eslint-disable` comment above the logo `<img>` was omitted because the rule doesn't flag an `<img>` inside `<picture>` (it reported an unused directive); the other two `<img>`s keep it. The no-next/image test checks for an import rather than the substring (the directive comment mentions it). Manual step 3 not run (no browser in this session): left for the PR (M5/M6).
