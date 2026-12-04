# T12: My account screens

Feature: tide
Status: done
Model: sonnet
Depends on: T03
Parallel group: D (with T07, T09, T10, T11; separate worktrees only)
Covers: R18 (back link), R23, R37 (placement only; styling is T04), R49 (My account), AT13, AT19, AT22 and AT23 (manual)

## Goal
My account's states put their buttons in a bottom group:
- signed out (the sign-in block), signed in (My interests, sign-out buttons, Delete, back link);
- the delete confirmation (Delete account, Keep my account);
- deleted, unreachable and unavailable.

"Back to start" becomes a 48px tap target. No copy, behaviour or role changes.

## Context to read first
- `CLAUDE.md`: *Next 16 gotchas* (account sign-in read only under `/account`; `accounts-separation.test.ts`; the `acct_notice` cookie; deletion).
- `.claude/features/tide/spec.md`: R23, R37, R49.
- `src/app/s/[code]/views/ui.tsx` (`ScreenActions`).
- `src/app/account/views/account-actions.tsx`, `signed-in.tsx`, `signed-out.tsx`, `deleted.tsx`, `unreachable.tsx`, `unavailable.tsx`, `back-link.tsx`.
- Must stay green unchanged (`src/app/account/account-copy.test.ts`):
  - `signed-in.tsx` contains `<PrimaryLink href={INTERESTS_PATH} prefetch={false}>My interests</PrimaryLink>`;
  - `account-actions.tsx` has `{children}` exactly once, before "Couldn't sign out. Please try again.";
  - "Keep my account" follows a closed `</form>` and a `<SecondaryButton` with `onClick`;
  - `<DangerButton onClick={openConfirm} disabled={outPending || allPending}>` is unchanged;
  - the `busy.current` guards are unchanged;
  - `signed-out.tsx` contains `<BackToStart />`;
  - `unavailable.tsx` contains no `<form`, `GoogleButton` or `PasswordForm`.

  Also `sign-in-return.test.ts` and `accounts-separation.test.ts`.

## Design (copied from plan.md)
- **`back-link.tsx`**: the class becomes `inline-flex min-h-12 items-center justify-center text-body-sm text-ink-muted underline underline-offset-4`.
- **`account-actions.tsx`**:
  - New optional prop `lead?: ReactNode` alongside `google` and `children`.
  - Confirming branch:
    - root `flex w-full flex-1 flex-col items-center gap-6` (was `gap-4`; adds `flex-1`);
    - the `ScreenHeader` (level 2) and the delete-failure alert stay;
    - `<ScreenActions>` wraps the Delete `<form …><DangerButton …/></form>` and the "Keep my account" `SecondaryButton`, in that order.
  - Default branch:
    - root `flex w-full flex-1 flex-col items-center gap-6`;
    - `{children}`, then the sign-out alert, then `<ScreenActions>` wrapping `{lead}`, the Sign out form, the all-devices form, the `DangerButton` (unchanged opening tag) and `<BackToStart />`.
  - The `DeletedView` early return is unchanged.
- **`signed-in.tsx`**: move the My interests `PrimaryLink` out of the children and pass it as `lead={<PrimaryLink href={INTERESTS_PATH} prefetch={false}>My interests</PrimaryLink>}` on `<AccountActions google={account.google} …>`. The literal stays byte-identical, and everything else in the children is unchanged.
- **`signed-out.tsx`**:
  - the header, `extra` and the Google-failed alert stay;
  - `<ScreenActions>` wraps `<GoogleButton next={next} />`, the "or" line, `<PasswordForm next={next} />`, the forgot line and `<BackToStart />`, in that order.
- **`deleted.tsx`**:
  - root `flex w-full flex-1 flex-col items-center gap-6` (was `gap-4`);
  - the header and Google note stay;
  - `<ScreenActions>` wraps the "Back to start" `PrimaryLink`.
- **`unreachable.tsx`**: `<ScreenActions>` wraps the Try again `PrimaryLink` and `<BackToStart />`.
- **`unavailable.tsx`**: `<ScreenActions>` wraps `<BackToStart />`.

## Files
- Modify: `src/app/account/views/account-actions.tsx`, `signed-in.tsx`, `signed-out.tsx`, `deleted.tsx`, `unreachable.tsx`, `unavailable.tsx`, `back-link.tsx`
- Create: `src/app/account/views/account-tide.test.ts`

## Steps
1. Write the test and watch it fail.
2. Make the changes. Import `ScreenActions` from `@/app/s/[code]/views/ui`.
3. Run `npm run check`, `npm test` and `npm run build`.
4. `npm run dev`. Check signed out (with the password error), signed in, the delete confirmation, deleted (use a throwaway local account) and unreachable (stop local Supabase). Record in the notes.

## Tests
`src/app/account/views/account-tide.test.ts` (source):
- **"R23: the signed-in actions sit in one bottom group"**: in `account-actions.tsx`:
  - `lead?: ReactNode` is declared;
  - `<ScreenActions>` appears exactly twice;
  - in the default branch's block, `{lead}` comes before `Sign out` and `<BackToStart />` comes after `<DangerButton onClick={openConfirm}`;
  - `{children}` comes before the first `<ScreenActions>` of the default branch.
- **"R49: the delete confirmation stacks danger then the way out"**: within the confirming branch's `<ScreenActions>` block, `<DangerButton type="submit"` comes before `Keep my account`.
- **"R23: My interests leads the group"**: `signed-in.tsx` contains `lead={<PrimaryLink href={INTERESTS_PATH} prefetch={false}>My interests</PrimaryLink>}`.
- **"R23: sign-in block at the bottom"**: in `signed-out.tsx`, `<ScreenActions>` comes before `<GoogleButton` and `</ScreenActions>` comes after `<BackToStart />`.
- **"R23: deleted, unreachable and unavailable"**: each contains `<ScreenActions>` exactly once.
- **"R18: Back to start is 48px tall"**: `back-link.tsx` contains `inline-flex min-h-12 items-center justify-center text-body-sm text-ink-muted underline underline-offset-4`.

Manual (PR): M1 state 13 (My account), M7 (focus ring on the Google button), M10 (Google button height equals Sign in), M11.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes, including `account-copy.test.ts` unchanged
- [ ] `npm run build` passes
- [ ] One commit: `T12: My account screens`
- [ ] `Status:` set to `done`

## Out of scope
- `google-button.tsx` and `text-field.tsx` classes (T04); `password-form.tsx` (unchanged).
- Interests, plans and profiles views (T11).

## Notes / blocked reason
Implemented as designed. Manual dev-server check (step 4) not run: no dev server, Docker or Supabase per instructions; left for the PR manual list (M1 state 13, M7, M10, M11).
