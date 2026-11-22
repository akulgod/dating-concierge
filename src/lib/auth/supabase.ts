import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ACCOUNT_COOKIE, ACCOUNT_PATH, AUTH_TIMEOUT_MS, accountCookieOptions, isAccountCookie, type AccountCookieOptions } from "@/lib/core/account";
import { accountEnv } from "./env";

export type CookieJar = {
  getAll(): { name: string; value: string }[];
  setAll(list: { name: string; value: string; options: AccountCookieOptions }[]): void;
};

export const accountCookiesOf = (list: { name: string; value: string }[]) => list.filter((c) => isAccountCookie(c.name));

// A hung Supabase becomes a retryable error after AUTH_TIMEOUT_MS.
export function timedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const timeout = AbortSignal.timeout(AUTH_TIMEOUT_MS);
  return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
}

// The only importer of @supabase/ssr. Null when sign-in is unavailable.
export function makeAccountClient(jar: CookieJar): SupabaseClient | null {
  const { available, url, key, secure } = accountEnv();
  if (!available || !url || !key) return null;
  return createServerClient(url, key, {
    cookies: {
      getAll: () => accountCookiesOf(jar.getAll()),
      setAll: (list) =>
        jar.setAll(list.map((c) => ({ name: c.name, value: c.value, options: accountCookieOptions(c.options, secure) }))),
    },
    cookieOptions: { name: ACCOUNT_COOKIE, path: ACCOUNT_PATH, httpOnly: true, sameSite: "lax", secure },
    auth: { flowType: "pkce", autoRefreshToken: false, persistSession: true, detectSessionInUrl: false },
    global: { fetch: timedFetch },
  });
}
