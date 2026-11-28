import { createHmac } from "node:crypto";
import { z } from "zod";

export const ACCOUNT_PATH = "/account";
export const PROFILES_PATH = "/account/profiles";
export const GOOGLE_START_PATH = "/account/google";
export const GOOGLE_CALLBACK_PATH = "/account/google/callback";
export const ACCOUNT_COOKIE = "acct";
export const NOTICE_COOKIE = "acct_notice";
export const NOTICE_VALUE = "google_failed";
export const NOTICE_DELETED = "deleted";
export const NOTICE_DELETED_GOOGLE = "deleted_google";
export const NOTICE_MAX_AGE_S = 30;
export const PASSWORD_ATTEMPT_LIMIT = 10;
export const PASSWORD_ATTEMPT_WINDOW_MIN = 15;
export const PASSWORD_FAIL_MIN_MS = 1000;
export const EMAIL_MAX = 254;
export const PASSWORD_MAX = 1024;
export const AUTH_TIMEOUT_MS = 5000;
// Set by the proxy on the request it forwards to /account (any client value is overwritten): "ok"
// once its sign-in check (and any token refresh) reached Supabase, otherwise "unreachable".
export const PROXY_CHECK_HEADER = "x-acct-check";
export type ProxyCheck = "ok" | "unreachable";

export type AccountCookieOptions = { path: "/account"; httpOnly: true; sameSite: "lax"; secure: boolean; maxAge?: number; expires?: Date };

export function accountCookieOptions(base: { maxAge?: number; expires?: Date } | undefined, secure: boolean): AccountCookieOptions {
  const out: AccountCookieOptions = { path: "/account", httpOnly: true, sameSite: "lax", secure };
  if (typeof base?.maxAge === "number") out.maxAge = base.maxAge;
  if (base?.expires instanceof Date) out.expires = base.expires;
  return out;
}

// The page load that shows the notice expires it (not a prefetch, and not a Server Action POST, whose
// own cookie writes would race it). Returns the cookie name to expire, or null.
export function shouldClearNotice(req: { method: string; headers: { has(name: string): boolean }; cookieNames: string[] }): string | null {
  if (req.method !== "GET" || req.headers.has("next-router-prefetch")) return null;
  return req.cookieNames.includes(NOTICE_COOKIE) ? NOTICE_COOKIE : null;
}

export function isAccountCookie(name: string): boolean {
  return /^acct(?:-code-verifier|-flows-code-verifier|-flow-[A-Za-z0-9_-]{8,64}-code-verifier)?(?:\.\d{1,3})?$/.test(name);
}

// A PKCE verifier cookie (any chunk): proof that this browser started a Google sign-in.
export function isVerifierCookie(name: string): boolean {
  return isAccountCookie(name) && /-code-verifier(?:\.\d{1,3})?$/.test(name);
}

export function signInAvailable(env: { vercelEnv?: string; url?: string; key?: string }): boolean {
  if (env.vercelEnv === "preview") return false;
  return !!env.url && !!env.key;
}

// Email is trimmed and lower-cased before the length and shape checks. The password is taken as typed.
export const PasswordSignInSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(EMAIL_MAX)
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/),
  password: z.string().min(1).max(PASSWORD_MAX),
});

export function parsePasswordSignIn(input: { email: unknown; password: unknown }): { email: string; password: string } | null {
  const r = PasswordSignInSchema.safeParse(input);
  return r.success ? { email: r.data.email, password: r.data.password } : null;
}

export function attemptKey(normalisedEmail: string, secret: Uint8Array): string {
  return createHmac("sha256", secret).update(normalisedEmail, "utf8").digest("hex");
}

export function failurePadMs(startedAt: number, now: number): number {
  return Math.max(0, PASSWORD_FAIL_MIN_MS - (now - startedAt));
}

// The PKCE verifier cookie lives on the host that starts Google sign-in, and the callback always
// returns to the site URL. On any other host, send the browser to the same account page on the
// canonical host first (the account page, or My Plans when sign-in started there).
export function canonicalAccountUrl(
  requestUrl: string,
  siteUrl: string | undefined,
  page: typeof ACCOUNT_PATH | "/account/plans" | typeof PROFILES_PATH = ACCOUNT_PATH,
): string | null {
  if (!siteUrl) return null;
  try {
    const site = new URL(siteUrl);
    if (new URL(requestUrl).origin === site.origin) return null;
    return new URL(page, site.origin).toString();
  } catch {
    return null;
  }
}

export function isPlausibleAuthCode(code: unknown): code is string {
  return typeof code === "string" && /^[A-Za-z0-9._~-]{8,256}$/.test(code);
}

export function isAuthorizeUrl(url: string, supabaseUrl: string): boolean {
  try {
    const u = new URL(url);
    const b = new URL(supabaseUrl);
    return (
      u.origin === b.origin &&
      u.pathname === "/auth/v1/authorize" &&
      u.searchParams.get("provider") === "google" &&
      !!u.searchParams.get("code_challenge") &&
      (u.searchParams.get("code_challenge_method") ?? "").toLowerCase() === "s256"
    );
  } catch {
    return false;
  }
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

export function providersOf(appMetadata: unknown): string[] {
  if (!isObject(appMetadata)) return [];
  if (Array.isArray(appMetadata.providers)) return appMetadata.providers.filter((p): p is string => typeof p === "string");
  if (typeof appMetadata.provider === "string") return [appMetadata.provider];
  return [];
}

export function displayName(userMetadata: unknown): string | null {
  if (!isObject(userMetadata)) return null;
  for (const k of ["full_name", "name"]) {
    const v = userMetadata[k];
    if (typeof v === "string") {
      const t = v.trim();
      if (t.length >= 1 && t.length <= 200) return t;
    }
  }
  return null;
}

export function formatCreated(iso: unknown): string | null {
  if (typeof iso !== "string") return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
}

export type AccountSummary = { email: string; name: string | null; created: string; google: boolean; password: boolean };

export function summariseAccount(u: { email?: unknown; created_at?: unknown; user_metadata?: unknown; app_metadata?: unknown }): AccountSummary | null {
  if (typeof u.email !== "string" || u.email === "") return null;
  const created = formatCreated(u.created_at);
  if (created === null) return null;
  const providers = providersOf(u.app_metadata);
  return {
    email: u.email,
    name: displayName(u.user_metadata),
    created,
    google: providers.includes("google"),
    password: providers.includes("email"),
  };
}

// The one-shot notice (acct_notice): a Google sign-in failed, or this browser just deleted its account.
// Deletion clears the sign-in cookies, which re-renders /account in the action's reply, so the
// confirmation is rendered by the page from this cookie rather than held in client state.
export type AccountNotice = "google_failed" | "deleted" | "deleted_google" | null;

export function parseNotice(value: string | undefined): AccountNotice {
  return value === NOTICE_VALUE || value === NOTICE_DELETED || value === NOTICE_DELETED_GOOGLE ? value : null;
}

// `handoff`: signed in with a save pending. The browser itself must load the save route, so its
// cookies reach the browser; a Server Action redirect would be fetched by the server instead.
export type PasswordFormState = { failed: boolean; handoff?: true };
// `invalid`: Supabase checked and refused the credentials. `unreachable`: it couldn't be asked
// (network, timeout, 5xx, rate limited), so no password was tested.
export type PasswordCheck = "ok" | "invalid" | "unreachable";
export type AccountActionState = { kind: "idle" } | { kind: "failed" } | { kind: "deleted"; google: boolean };
export type AccountUser = { id: string; email: string | null; created_at: string; user_metadata: unknown; app_metadata: unknown };
export type UserCheck = { kind: "user"; user: AccountUser } | { kind: "none" } | { kind: "unreachable" };

export function classifyAuthError(e: unknown): "none" | "unreachable" {
  if (!isObject(e)) return "unreachable";
  if (e.name === "AuthSessionMissingError") return "none";
  if (typeof e.status === "number" && e.status >= 400 && e.status <= 499 && e.status !== 429) return "none";
  return "unreachable";
}
