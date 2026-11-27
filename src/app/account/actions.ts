"use server";

import { redirect } from "next/navigation";
import { ACCOUNT_PATH, attemptKey, type AccountActionState, type PasswordFormState } from "@/lib/core/account";
import { logEvent } from "@/lib/core/log-event";
import { accountEnv } from "@/lib/auth/env";
import { authPort, clearAccountCookies, clearNotice, setDeletedNotice } from "@/lib/auth/server";
import { beginPasswordAttempt, deleteAuthUser, forgetPasswordAttempt, passwordAttemptSecret } from "@/lib/db/accounts";
import { handleDeleteAccount, handleSignOut } from "@/lib/flows/account";
import { handlePasswordSignIn } from "@/lib/flows/password-sign-in";
import { afterSignInPath, NEXT_FIELD } from "@/lib/core/my-plans";
import { hasPendingSave } from "@/lib/auth/my-plans";
import { SAVE_HANDOFF_PATH } from "@/lib/core/plan-handoff";

// The flows catch their own errors, so there is no try here and redirect() can throw freely.

export async function signInWithPassword(_prev: PasswordFormState, formData: FormData): Promise<PasswordFormState> {
  const r = await handlePasswordSignIn(
    {
      available: accountEnv().available,
      signIn: async (e, p) => (await (await authPort())?.signInWithPassword(e, p)) ?? "unreachable",
      beginAttempt: beginPasswordAttempt,
      forgetAttempt: forgetPasswordAttempt,
      keyFor: (e) => attemptKey(e, passwordAttemptSecret()),
      now: () => Date.now(),
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      log: logEvent,
    },
    { email: formData.get("email"), password: formData.get("password") },
  );
  if (r.ok) {
    await clearNotice();
    const to = afterSignInPath({ pendingSave: await hasPendingSave(), next: formData.get(NEXT_FIELD) });
    // Next fetches an action's redirect target on the server, so the save route's cookies would never
    // reach the browser; the form loads it instead.
    if (to === SAVE_HANDOFF_PATH) return { failed: false, handoff: true };
    redirect(to);
  }
  return { failed: true };
}

export async function signOut(_prev: AccountActionState, _fd: FormData): Promise<AccountActionState> {
  const r = await handleSignOut({ auth: await authPort(), log: logEvent }, "local");
  if (r.ok) {
    await clearNotice();
    redirect(ACCOUNT_PATH);
  }
  return { kind: "failed" };
}

export async function signOutEverywhere(_prev: AccountActionState, _fd: FormData): Promise<AccountActionState> {
  const r = await handleSignOut({ auth: await authPort(), log: logEvent }, "global");
  if (r.ok) {
    await clearNotice();
    redirect(ACCOUNT_PATH);
  }
  return { kind: "failed" };
}

export async function deleteAccount(_prev: AccountActionState, _fd: FormData): Promise<AccountActionState> {
  const r = await handleDeleteAccount({
    auth: await authPort(),
    deleteUser: deleteAuthUser,
    clearCookies: clearAccountCookies,
    log: logEvent,
  });
  if (r.kind === "signed_out") redirect(ACCOUNT_PATH);
  if (r.kind === "deleted") {
    // Clearing the cookies re-renders /account in this reply; the page shows the confirmation from the notice.
    const google = r.google;
    await setDeletedNotice(google);
    return { kind: "deleted", google };
  }
  return { kind: "failed" };
}
