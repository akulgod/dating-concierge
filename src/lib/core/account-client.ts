import type { AccountActionState } from "./account";

// Client-side rules for the account forms. No Node imports: client components load this module.

/**
 * Guards a form's submit with a ref, because two taps or key presses can land before `pending`
 * re-renders: the first submit goes through and marks the ref busy, later ones are cancelled
 * (which also stops React running the form action) until the caller clears the ref.
 */
export function guardSubmit(busy: { current: boolean }, e: { preventDefault(): void }): void {
  if (busy.current) e.preventDefault();
  else busy.current = true;
}

/** A delete failure shows only if it came after the confirmation was (re)opened. */
export function deleteFailureVisible(state: AccountActionState, dismissed: AccountActionState): boolean {
  return state.kind === "failed" && state !== dismissed;
}
