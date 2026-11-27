import { describe, it, expect } from "vitest";
import {
  accountCookieOptions, isAccountCookie, signInAvailable, isVerifierCookie, parseNotice, shouldClearNotice, canonicalAccountUrl, parsePasswordSignIn, PasswordSignInSchema, attemptKey, failurePadMs,
  isPlausibleAuthCode, isAuthorizeUrl, providersOf, displayName, formatCreated, summariseAccount,
  classifyAuthError, AUTH_TIMEOUT_MS,
} from "./account";

describe("account cookies", () => {
  it("AT28/AT4: forces account options", () => {
    expect(accountCookieOptions({ maxAge: 34560000, path: "/", httpOnly: false, sameSite: "none", domain: "x.com" } as never, true))
      .toEqual({ path: "/account", httpOnly: true, sameSite: "lax", secure: true, maxAge: 34560000 });
  });
  it("AT27: keeps the library's lifetime", () => {
    expect(accountCookieOptions({ maxAge: 400 * 24 * 3600 }, true).maxAge).toBe(400 * 24 * 3600);
    const d = new Date();
    expect(accountCookieOptions({ expires: d }, true).expires).toBe(d);
    const o = accountCookieOptions(undefined, true);
    expect("maxAge" in o).toBe(false);
    expect("expires" in o).toBe(false);
  });
  it("removal keeps maxAge 0", () => {
    expect(accountCookieOptions({ maxAge: 0 }, true).maxAge).toBe(0);
  });
  it("secure follows the flag", () => {
    expect(accountCookieOptions(undefined, false).secure).toBe(false);
  });
  it("isAccountCookie", () => {
    for (const n of ["acct", "acct.0", "acct.12", "acct-code-verifier", "acct-code-verifier.0", "acct-flows-code-verifier", "acct-flow-f766fad6a973400394d1feaf8dedc273-code-verifier"]) expect(isAccountCookie(n)).toBe(true);
    for (const n of ["acct_notice", "p_123", "sb-127-auth-token", "acct.", "acct.1234", "xacct", "acct-user", "acct-flow-short-code-verifier"]) expect(isAccountCookie(n)).toBe(false);
  });
});

describe("signInAvailable", () => {
  it("AT45: preview is off", () => {
    expect(signInAvailable({ vercelEnv: "preview", url: "u", key: "k" })).toBe(false);
    expect(signInAvailable({ vercelEnv: "production", url: "u", key: "k" })).toBe(true);
    expect(signInAvailable({ url: "u", key: "k" })).toBe(true);
    expect(signInAvailable({ url: "u", key: "" })).toBe(false);
    expect(signInAvailable({ url: undefined, key: "k" })).toBe(false);
    expect(signInAvailable({ vercelEnv: "development", url: "u", key: "k" })).toBe(true);
  });
});

describe("canonicalAccountUrl", () => {
  const SITE = "https://app.example.invalid";
  it("null on the canonical host or without a site URL", () => {
    expect(canonicalAccountUrl(`${SITE}/account/google`, SITE)).toBeNull();
    expect(canonicalAccountUrl(`${SITE}/account/google`, `${SITE}/`)).toBeNull();
    expect(canonicalAccountUrl("https://other.example.invalid/account/google", undefined)).toBeNull();
    expect(canonicalAccountUrl("https://other.example.invalid/account/google", "not a url")).toBeNull();
  });
  it("the canonical account page on any other host", () => {
    expect(canonicalAccountUrl("https://alias.example.invalid/account/google", SITE)).toBe(`${SITE}/account`);
    expect(canonicalAccountUrl("http://app.example.invalid/account/google", SITE)).toBe(`${SITE}/account`);
    expect(canonicalAccountUrl("http://127.0.0.1:3000/account/google", "http://localhost:3000")).toBe("http://localhost:3000/account");
  });
  it("My Plans when sign-in started there", () => {
    expect(canonicalAccountUrl("https://alias.example.invalid/account/google", SITE, "/account/plans")).toBe(`${SITE}/account/plans`);
    expect(canonicalAccountUrl(`${SITE}/account/google`, SITE, "/account/plans")).toBeNull();
  });
});

describe("shouldClearNotice", () => {
  const h = (...names: string[]) => new Headers(names.map((n) => [n, "1"]));
  it("a page load with the notice expires it", () => {
    expect(shouldClearNotice({ method: "GET", headers: h(), cookieNames: ["acct", "acct_notice"] })).toBe("acct_notice");
  });
  it("leaves it for prefetches, Server Action POSTs and requests without it", () => {
    expect(shouldClearNotice({ method: "GET", headers: h("next-router-prefetch"), cookieNames: ["acct_notice"] })).toBeNull();
    expect(shouldClearNotice({ method: "POST", headers: h(), cookieNames: ["acct_notice"] })).toBeNull();
    expect(shouldClearNotice({ method: "GET", headers: h(), cookieNames: ["acct"] })).toBeNull();
  });
});

describe("parseNotice", () => {
  it("only the three known values", () => {
    for (const v of ["google_failed", "deleted", "deleted_google"] as const) expect(parseNotice(v)).toBe(v);
    for (const v of [undefined, "", "DELETED", "deleted ", "x"]) expect(parseNotice(v)).toBeNull();
  });
});

describe("isVerifierCookie", () => {
  it("matches only PKCE verifier cookies", () => {
    for (const n of ["acct-code-verifier", "acct-code-verifier.0", "acct-flows-code-verifier", "acct-flow-f766fad6a973400394d1feaf8dedc273-code-verifier.1"])
      expect(isVerifierCookie(n), n).toBe(true);
    for (const n of ["acct", "acct.0", "acct_notice", "x-code-verifier", "sb-code-verifier", "acct-flow-short-code-verifier"]) expect(isVerifierCookie(n), n).toBe(false);
  });
});

describe("parsePasswordSignIn", () => {
  it("accepts and normalises", () => {
    expect(parsePasswordSignIn({ email: "  Tester@Example.COM ", password: " pw with spaces " }))
      .toEqual({ email: "tester@example.com", password: " pw with spaces " });
  });
  it("AT21: rejects bad input", () => {
    const fileLike = { name: "a.txt", size: 1 };
    for (const email of ["", "no-at", "a@b", "a b@c.d", "x".repeat(250) + "@a.bc", null, 42, fileLike]) {
      expect(parsePasswordSignIn({ email, password: "pw" })).toBeNull();
    }
    for (const password of ["", null, "x".repeat(1025), 42]) {
      expect(parsePasswordSignIn({ email: "a@b.cd", password })).toBeNull();
    }
  });
  it("trims before the length checks", () => {
    const local = "x".repeat(254 - "@a.bc".length);
    expect(parsePasswordSignIn({ email: `  ${local}@a.bc  `, password: "pw" })).toEqual({ email: `${local}@a.bc`, password: "pw" });
    expect(parsePasswordSignIn({ email: "  a@  ", password: "pw" })).toBeNull();
  });
  it("is a Zod schema that never echoes input in its issues", () => {
    const r = PasswordSignInSchema.safeParse({ email: "secret@nope", password: "hunter2" });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).not.toContain("hunter2");
    expect(JSON.stringify(r.error?.issues)).not.toContain("secret@nope");
    expect(PasswordSignInSchema.safeParse({ email: "a@b.cd", password: "pw", extra: 1 }).success).toBe(true);
  });
});

describe("attemptKey", () => {
  it("is a keyed hex hash", () => {
    const s = new Uint8Array([1, 2, 3]);
    const k = attemptKey("a@b.cd", s);
    expect(k).toMatch(/^[0-9a-f]{64}$/);
    expect(attemptKey("a@b.cd", s)).toBe(k);
    expect(attemptKey("a@b.cd", new Uint8Array([4]))).not.toBe(k);
    expect(k).not.toContain("a@b.cd");
  });
});

describe("failurePadMs", () => {
  it("pads to one second", () => {
    expect(failurePadMs(0, 200)).toBe(800);
    expect(failurePadMs(0, 1000)).toBe(0);
    expect(failurePadMs(0, 1500)).toBe(0);
  });
});

describe("isPlausibleAuthCode", () => {
  it("checks shape", () => {
    for (const c of ["123e4567-e89b-12d3-a456-426614174000", "abc12345"]) expect(isPlausibleAuthCode(c)).toBe(true);
    for (const c of ["", "short", "has space 123", "a".repeat(257), null, 123, "<script>xx"]) expect(isPlausibleAuthCode(c)).toBe(false);
  });
});

describe("isAuthorizeUrl", () => {
  const base = "http://127.0.0.1:55321";
  const ok = `${base}/auth/v1/authorize?provider=google&redirect_to=x&code_challenge=abc&code_challenge_method=`;
  it("accepts the Google authorize URL", () => {
    expect(isAuthorizeUrl(ok + "s256", base)).toBe(true);
    expect(isAuthorizeUrl(ok + "S256", base)).toBe(true);
  });
  it("rejects everything else", () => {
    expect(isAuthorizeUrl(ok.replace("127.0.0.1:55321", "evil.example") + "s256", base)).toBe(false);
    expect(isAuthorizeUrl(ok.replace("authorize", "authorizeX") + "s256", base)).toBe(false);
    expect(isAuthorizeUrl(ok.replace("google", "github") + "s256", base)).toBe(false);
    expect(isAuthorizeUrl(`${base}/auth/v1/authorize?provider=google&code_challenge_method=s256`, base)).toBe(false);
    expect(isAuthorizeUrl(ok + "plain", base)).toBe(false);
    expect(isAuthorizeUrl("not a url", base)).toBe(false);
  });
});

describe("providersOf", () => {
  it("reads providers", () => {
    expect(providersOf({ providers: ["email", "google", 3] })).toEqual(["email", "google"]);
    expect(providersOf({ provider: "google" })).toEqual(["google"]);
    for (const v of [null, "x", {}]) expect(providersOf(v)).toEqual([]);
  });
});

describe("displayName", () => {
  it("AT31: picks a trimmed name", () => {
    expect(displayName({ full_name: " Ada L ", name: "Ada" })).toBe("Ada L");
    expect(displayName({ name: "Ada" })).toBe("Ada");
    expect(displayName({ full_name: "  ", name: "B" })).toBe("B");
    for (const v of [{}, null, { name: 5 }, { name: "x".repeat(201) }]) expect(displayName(v)).toBeNull();
  });
});

describe("formatCreated", () => {
  it("formats in UTC", () => {
    expect(formatCreated("2026-11-22T10:00:00Z")).toBe("22 November 2026");
    expect(formatCreated("2026-11-22T23:59:00-05:00")).toBe("23 November 2026");
    for (const v of ["nope", null, 123]) expect(formatCreated(v)).toBeNull();
  });
});

describe("summariseAccount", () => {
  const base = { email: "a@example.invalid", created_at: "2026-11-22T10:00:00Z", id: "u1" };
  it("AT9: Google", () => {
    const s = summariseAccount({ ...base, user_metadata: { full_name: "Ada", avatar_url: "https://x" }, app_metadata: { provider: "google", providers: ["google"] } } as never);
    expect(s).toEqual({ email: "a@example.invalid", name: "Ada", created: "22 November 2026", google: true, password: false });
  });
  it("password, no name", () => {
    expect(summariseAccount({ ...base, user_metadata: {}, app_metadata: { providers: ["email"] } })).toMatchObject({ name: null, google: false, password: true });
  });
  it("linked", () => {
    expect(summariseAccount({ ...base, app_metadata: { providers: ["email", "google"] } })).toMatchObject({ google: true, password: true });
  });
  it("refuses", () => {
    expect(summariseAccount({ created_at: base.created_at })).toBeNull();
    expect(summariseAccount({ ...base, email: "" })).toBeNull();
    expect(summariseAccount({ ...base, created_at: "bad" })).toBeNull();
  });
});

describe("classifyAuthError", () => {
  it("couldn't check", () => {
    const none = [
      { name: "AuthSessionMissingError" }, { name: "AuthApiError", status: 401 },
      { name: "AuthApiError", status: 403, code: "session_not_found" }, { name: "AuthApiError", status: 403, code: "user_not_found" },
      { status: 403, code: "session_not_found" }, { status: 400 }, { status: 404 }, { status: 422 },
    ];
    for (const e of none) expect(classifyAuthError(e)).toBe("none");
    const unreachable = [
      { name: "AuthRetryableFetchError", status: 0 }, { name: "AuthRetryableFetchError", status: 503 }, { status: 500 },
      { status: 429 }, { name: "AuthUnknownError" }, {}, null, "x", new Error("boom"),
    ];
    for (const e of unreachable) expect(classifyAuthError(e)).toBe("unreachable");
  });
});

it("AUTH_TIMEOUT_MS is 5000", () => expect(AUTH_TIMEOUT_MS).toBe(5000));
