import "server-only";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  GOOGLE_CALLBACK_PATH,
  NOTICE_COOKIE,
  NOTICE_DELETED,
  NOTICE_DELETED_GOOGLE,
  NOTICE_MAX_AGE_S,
  NOTICE_VALUE,
  PROXY_CHECK_HEADER,
  accountCookieOptions,
  classifyAuthError,
  isAccountCookie,
  parseNotice,
  type AccountNotice,
  type PasswordCheck,
  type UserCheck,
} from "@/lib/core/account";
import { logEvent } from "@/lib/core/log-event";
import { loadAccount, type AccountView, type AuthPort } from "@/lib/flows/account";
import { accountEnv } from "./env";
import { makeAccountClient } from "./supabase";

// The real AuthPort over the account client and Next's cookie store. Adapters never throw, never
// return or log Supabase error objects, and never read provider tokens (R14, R36).

async function accountClient(): Promise<SupabaseClient | null> {
  const store = await cookies();
  return makeAccountClient({
    getAll: () => store.getAll(),
    setAll: (list) => {
      try {
        for (const c of list) store.set(c.name, c.value, c.options);
      } catch {
        // Server Component render: the proxy has already refreshed
      }
    },
  });
}

async function safely<T>(fallback: T, f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch {
    return fallback;
  }
}

export async function authPort(): Promise<AuthPort | null> {
  const c = await accountClient();
  if (c === null) return null;
  return {
    // Never clears cookies for `unreachable`: auth-js keeps the stored session on retryable errors.
    getUser: () =>
      safely<UserCheck>({ kind: "unreachable" }, async () => {
        const { data, error } = await c.auth.getUser();
        if (error) return { kind: classifyAuthError(error) };
        const u = data.user;
        if (!u) return { kind: "none" };
        return {
          kind: "user",
          user: { id: u.id, email: u.email ?? null, created_at: u.created_at, user_metadata: u.user_metadata, app_metadata: u.app_metadata },
        };
      }),
    // scopes "openid": GoTrue's Google provider asks only for `email profile` (T01 F5, P14).
    startGoogle: (redirectTo) =>
      safely<string | null>(null, async () => {
        const r = await c.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo, skipBrowserRedirect: true, scopes: "openid" },
        });
        return r.error ? null : (r.data.url ?? null);
      }),
    exchangeCode: (code) => safely(false, async () => !(await c.auth.exchangeCodeForSession(code)).error),
    refresh: () => safely(false, async () => !(await c.auth.refreshSession()).error),
    signOut: (scope) => safely(false, async () => !(await c.auth.signOut({ scope })).error),
    // A refused sign-in is `invalid` (counted toward the lock); an outage is `unreachable` (not counted).
    signInWithPassword: (email, password) =>
      safely<PasswordCheck>("unreachable", async () => {
        const { error } = await c.auth.signInWithPassword({ email, password });
        if (!error) return "ok";
        return classifyAuthError(error) === "none" ? "invalid" : "unreachable";
      }),
  };
}

// Finds every account cookie by name rule (chunks and PKCE verifiers included), never a fixed list.
export async function clearAccountCookies(): Promise<void> {
  const store = await cookies();
  const { secure } = accountEnv();
  for (const c of store.getAll()) {
    if (isAccountCookie(c.name)) store.set(c.name, "", accountCookieOptions({ maxAge: 0 }, secure));
  }
}

export async function readNotice(): Promise<AccountNotice> {
  const store = await cookies();
  return parseNotice(store.get(NOTICE_COOKIE)?.value);
}

export async function setNotice(value: string = NOTICE_VALUE): Promise<void> {
  const store = await cookies();
  store.set(NOTICE_COOKIE, value, accountCookieOptions({ maxAge: NOTICE_MAX_AGE_S }, accountEnv().secure));
}

// Never throws: the account is already deleted, and the action must still reply.
export async function setDeletedNotice(google: boolean): Promise<void> {
  try {
    await setNotice(google ? NOTICE_DELETED_GOOGLE : NOTICE_DELETED);
  } catch {
    // ignored: the page then shows the signed-out view
  }
}

export async function clearNotice(): Promise<void> {
  const store = await cookies();
  if (store.has(NOTICE_COOKIE)) store.set(NOTICE_COOKIE, "", accountCookieOptions({ maxAge: 0 }, accountEnv().secure));
}

export async function loadAccountView(): Promise<AccountView> {
  // auth-js reads Date.now() while loading the session; wait for a real request before building the client.
  await connection();
  const proxyCheck = (await headers()).get(PROXY_CHECK_HEADER);
  return loadAccount({ available: accountEnv().available, auth: await authPort(), proxyCheck, notice: await readNotice(), log: logEvent });
}

export function googleRedirectTo(): string {
  return `${(accountEnv().siteUrl ?? "").replace(/\/$/, "")}${GOOGLE_CALLBACK_PATH}`;
}
