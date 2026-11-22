"use client";

import { useActionState, useState, type ReactNode } from "react";
import { deleteAccount, signOut, signOutEverywhere } from "@/app/account/actions";
import type { AccountActionState } from "@/lib/core/account";
import { DangerButton, ScreenHeader, SecondaryButton } from "@/app/s/[code]/views/ui";
import { DeletedView } from "./deleted";

const idle: AccountActionState = { kind: "idle" };

export function AccountActions({ children }: { google: boolean; children: ReactNode }) {
  const [outState, outAction, outPending] = useActionState(signOut, idle);
  const [allState, allAction, allPending] = useActionState(signOutEverywhere, idle);
  const [delState, delAction, delPending] = useActionState(deleteAccount, idle);
  const [confirming, setConfirming] = useState(false);

  // Normally the page has already re-rendered as the deleted view (from the notice cookie).
  if (delState.kind === "deleted") return <DeletedView google={delState.google} />;

  if (confirming) {
    return (
      <div className="flex w-full flex-col items-center gap-4">
        <ScreenHeader
          level={2}
          title="Delete your account?"
          subtitle="This permanently deletes your account and everything saved in it, and signs you out on every device. It can't be undone. Sessions you're in aren't affected."
        />
        {delState.kind === "failed" && (
          <p role="alert" className="text-body text-danger">
            {"We couldn't delete your account. Nothing was removed. Please try again."}
          </p>
        )}
        <form action={delAction} className="w-full">
          <DangerButton type="submit" disabled={delPending}>
            {delPending ? "Deleting…" : "Delete account"}
          </DangerButton>
        </form>
        <SecondaryButton onClick={() => setConfirming(false)} disabled={delPending}>
          Keep my account
        </SecondaryButton>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-center gap-4">
      {children}
      {(outState.kind === "failed" || allState.kind === "failed") && (
        <p role="alert" className="text-body text-danger">
          {"Couldn't sign out. Please try again."}
        </p>
      )}
      <form action={outAction} className="w-full">
        <SecondaryButton type="submit" disabled={outPending}>
          {outPending ? "Signing out…" : "Sign out"}
        </SecondaryButton>
      </form>
      <form action={allAction} className="w-full">
        <SecondaryButton type="submit" disabled={allPending}>
          {allPending ? "Signing out…" : "Sign out on all devices"}
        </SecondaryButton>
      </form>
      <DangerButton onClick={() => setConfirming(true)}>Delete account</DangerButton>
    </div>
  );
}
