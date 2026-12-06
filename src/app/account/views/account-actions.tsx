"use client";

import { BackToStart } from "./back-link";
import { useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { deleteAccount, signOut, signOutEverywhere } from "@/app/account/actions";
import type { AccountActionState } from "@/lib/core/account";
import { deleteFailureVisible, guardSubmit } from "@/lib/core/account-client";
import { DangerButton, ScreenActions, ScreenHeader, SecondaryButton } from "@/app/s/[code]/views/ui";
import { DeletedView } from "./deleted";

const idle: AccountActionState = { kind: "idle" };

export function AccountActions({ children, lead }: { google: boolean; lead?: ReactNode; children: ReactNode }) {
  const [outState, outAction, outPending] = useActionState(signOut, idle);
  const [allState, allAction, allPending] = useActionState(signOutEverywhere, idle);
  const [delState, delAction, delPending] = useActionState(deleteAccount, idle);
  const [confirming, setConfirming] = useState(false);
  // The delete result already seen when the confirmation was last opened: only a newer failure shows.
  const [dismissed, setDismissed] = useState<AccountActionState>(idle);
  // One submission at a time across all three forms: a ref, because two taps can land before
  // `pending` re-renders.
  const busy = useRef(false);
  const anyPending = outPending || allPending || delPending;
  useEffect(() => {
    if (!anyPending) busy.current = false;
  }, [anyPending]);
  const guard = (e: FormEvent<HTMLFormElement>) => guardSubmit(busy, e);
  const openConfirm = () => {
    setDismissed(delState);
    setConfirming(true);
  };

  // Normally the page has already re-rendered as the deleted view (from the notice cookie).
  if (delState.kind === "deleted") return <DeletedView google={delState.google} />;

  if (confirming) {
    return (
      <div className="flex w-full flex-1 flex-col items-center gap-6">
        <ScreenHeader
          level={2}
          title="Delete your account?"
          subtitle="This permanently deletes your account and everything saved in it, and signs you out on every device. It can't be undone. Sessions you're in aren't affected."
        />
        {deleteFailureVisible(delState, dismissed) && (
          <p role="alert" className="text-body text-danger">
            {"We couldn't delete your account. Nothing was removed. Please try again."}
          </p>
        )}
        <ScreenActions>
          <form action={delAction} onSubmit={guard} className="w-full">
            <DangerButton type="submit" disabled={delPending}>
              {delPending ? "Deleting…" : "Delete account"}
            </DangerButton>
          </form>
          <SecondaryButton onClick={() => setConfirming(false)} disabled={delPending}>
            Keep my account
          </SecondaryButton>
        </ScreenActions>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-1 flex-col items-center gap-6">
      {children}
      {(outState.kind === "failed" || allState.kind === "failed") && (
        <p role="alert" className="text-body text-danger">
          {"Couldn't sign out. Please try again."}
        </p>
      )}
      <ScreenActions>
        {lead}
        <form action={outAction} onSubmit={guard} className="w-full">
          <SecondaryButton type="submit" disabled={outPending || allPending}>
            {outPending ? "Signing out…" : "Sign out"}
          </SecondaryButton>
        </form>
        <form action={allAction} onSubmit={guard} className="w-full">
          <SecondaryButton type="submit" disabled={outPending || allPending}>
            {allPending ? "Signing out…" : "Sign out on all devices"}
          </SecondaryButton>
        </form>
        <DangerButton onClick={openConfirm} disabled={outPending || allPending}>
          Delete account
        </DangerButton>
        <BackToStart />
      </ScreenActions>
    </div>
  );
}
