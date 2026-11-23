import type { LogEvent } from "@/lib/core/log-event";
import {
  isAuthorizeUrl,
  isPlausibleAuthCode,
  providersOf,
  summariseAccount,
  type AccountSummary,
  type AccountNotice,
  type AccountUser,
  type PasswordCheck,
  type UserCheck,
} from "@/lib/core/account";

export type { AccountUser, UserCheck };
export type AuthPort = {
  getUser(): Promise<UserCheck>;
  startGoogle(redirectTo: string): Promise<string | null>;
  exchangeCode(code: string): Promise<boolean>;
  refresh(): Promise<boolean>;
  signOut(scope: "local" | "global"): Promise<boolean>;
  signInWithPassword(email: string, password: string): Promise<PasswordCheck>;
};
export type AccountView =
  | { kind: "unavailable" }
  | { kind: "unreachable" }
  | { kind: "signed_out"; googleFailed: boolean }
  | { kind: "deleted"; google: boolean }
  | { kind: "signed_in"; account: AccountSummary };

async function check(auth: Pick<AuthPort, "getUser">): Promise<UserCheck> {
  try {
    return await auth.getUser();
  } catch {
    return { kind: "unreachable" };
  }
}

async function attempt(f: () => Promise<boolean>): Promise<boolean> {
  try {
    return await f();
  } catch {
    return false;
  }
}

// `proxyCheck` is the proxy's PROXY_CHECK_HEADER. The page can't write cookies, so it must never
// refresh tokens itself: unless the proxy's check (and refresh) reached Supabase, it shows the
// couldn't-check view without asking Supabase again (R43).
export async function loadAccount(deps: {
  available: boolean;
  auth: Pick<AuthPort, "getUser"> | null;
  proxyCheck: string | null;
  notice: AccountNotice;
  log(e: LogEvent): void;
}): Promise<AccountView> {
  if (!deps.available || deps.auth === null) return { kind: "unavailable" };
  const r: UserCheck = deps.proxyCheck === "ok" ? await check(deps.auth) : { kind: "unreachable" };
  if (r.kind === "user") {
    const account = summariseAccount(r.user);
    if (account) return { kind: "signed_in", account };
  }
  // Just deleted (R32): the confirmation, even if Supabase is down, unless someone is signed in again.
  if (deps.notice === "deleted" || deps.notice === "deleted_google") return { kind: "deleted", google: deps.notice === "deleted_google" };
  if (r.kind === "unreachable") {
    deps.log("account_check_failed");
    return { kind: "unreachable" };
  }
  return { kind: "signed_out", googleFailed: deps.notice === "google_failed" };
}

export async function handleGoogleStart(deps: {
  available: boolean;
  auth: Pick<AuthPort, "startGoogle"> | null;
  redirectTo: string;
  supabaseUrl: string;
  log(e: LogEvent): void;
}): Promise<{ kind: "redirect"; to: string } | { kind: "unavailable" } | { kind: "failed" }> {
  if (!deps.available || deps.auth === null) return { kind: "unavailable" };
  let url: string | null = null;
  try {
    url = await deps.auth.startGoogle(deps.redirectTo);
  } catch {
    url = null;
  }
  if (url === null || !isAuthorizeUrl(url, deps.supabaseUrl)) {
    deps.log("account_google_failed");
    return { kind: "failed" };
  }
  return { kind: "redirect", to: url };
}

export async function handleGoogleCallback(
  deps: {
    available: boolean;
    auth: Pick<AuthPort, "exchangeCode" | "refresh" | "signOut"> | null;
    // A PKCE verifier cookie is present: this browser started the flow. Without one no exchange can
    // run, so the request can't be ours (a cross-site link): an existing sign-in is left untouched.
    hasVerifier: boolean;
    clearCookies(): Promise<void>;
    log(e: LogEvent): void;
  },
  code: unknown,
): Promise<{ kind: "signed_in" } | { kind: "failed" } | { kind: "unavailable" }> {
  const auth = deps.auth;
  if (!deps.available || auth === null) return { kind: "unavailable" };
  if (!deps.hasVerifier) {
    deps.log("account_google_failed");
    return { kind: "failed" };
  }
  if (isPlausibleAuthCode(code) && (await attempt(() => auth.exchangeCode(code))) && (await attempt(() => auth.refresh()))) {
    return { kind: "signed_in" };
  }
  await attempt(() => auth.signOut("local"));
  try {
    await deps.clearCookies();
  } catch {
    // ignored: the failure result is the same
  }
  deps.log("account_google_failed");
  return { kind: "failed" };
}

export async function handleSignOut(
  deps: { auth: Pick<AuthPort, "signOut"> | null; log(e: LogEvent): void },
  scope: "local" | "global",
): Promise<{ ok: boolean }> {
  const auth = deps.auth;
  if (auth === null) return { ok: true };
  const ok = await attempt(() => auth.signOut(scope));
  if (!ok) deps.log("account_sign_out_failed");
  return { ok };
}

export async function handleDeleteAccount(deps: {
  auth: Pick<AuthPort, "getUser"> | null;
  deleteUser(id: string): Promise<boolean>;
  clearCookies(): Promise<void>;
  log(e: LogEvent): void;
}): Promise<{ kind: "signed_out" } | { kind: "deleted"; google: boolean } | { kind: "failed" }> {
  if (deps.auth === null) return { kind: "signed_out" };
  const r = await check(deps.auth);
  if (r.kind === "none") return { kind: "signed_out" };
  if (r.kind === "unreachable") {
    deps.log("account_check_failed");
    return { kind: "failed" };
  }
  const u = r.user;
  const google = providersOf(u.app_metadata).includes("google");
  if (!(await attempt(() => deps.deleteUser(u.id)))) {
    deps.log("account_delete_failed");
    return { kind: "failed" };
  }
  try {
    await deps.clearCookies();
  } catch {
    // ignored: the account is already deleted
  }
  return { kind: "deleted", google };
}
