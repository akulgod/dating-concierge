import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import nextConfig from "../next.config";
import { config, proxy } from "./proxy";

function stubAvailable() {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:55321");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("VERCEL_ENV", "");
}
const forwarded = (res: Response) => res.headers.get("x-middleware-request-x-acct-check");
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const USER = { id: "u-1", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-11-22T10:00:00Z" };
function session(accessToken: string, refreshToken: string, expiresAt: number) {
  return { access_token: accessToken, refresh_token: refreshToken, token_type: "bearer", expires_in: 3600, expires_at: expiresAt, user: USER };
}
// A stored session whose access token has expired, so getUser() must refresh first.
const EXPIRED = "base64-" + Buffer.from(JSON.stringify(session("old-access", "old-refresh", Math.floor(Date.now() / 1000) - 60))).toString("base64url");

const src = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const read = (p: string) => readFileSync(src(p), "utf8");
const matches = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig, url });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("proxy matcher", () => {
  it("AT4: runs on the account page", () => {
    expect(matches("/account")).toBe(true);
  });

  it("AT4: never on session or other routes", () => {
    for (const url of [
      "/",
      "/s/AbCdEf12",
      "/s/AbCdEf12/photo/1?t=x",
      "/s/AbCdEf12/card/1",
      "/area-suggestions",
      "/account/google",
      "/account/google/callback?code=x",
      "/account/plans/save",
      "/account/plans/x",
      "/account/plansx",
      "/accounts",
      "/accountx",
      "/_next/static/chunk.js",
    ]) {
      expect(matches(url), url).toBe(false);
    }
  });

  it("matcher is exactly the account page, My interests, My Plans and Friends & groups", () => {
    expect(config.matcher).toEqual(["/account", "/account/interests", "/account/plans", "/account/profiles"]);
  });

  it("runs on Friends & groups", () => {
    expect(matches("/account/profiles")).toBe(true);
    for (const url of ["/account/profiles/x", "/account/profile", "/account/profilesx"]) expect(matches(url), url).toBe(false);
  });

  it("runs on My Plans", () => {
    expect(matches("/account/plans")).toBe(true);
  });
});

describe("proxy", () => {
  it("unavailable passes through without Supabase", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:55321");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    vi.stubEnv("VERCEL_ENV", "preview");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const res = await proxy(new NextRequest("http://localhost/account", { headers: { cookie: "acct=x" } }));
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("no session cookie, no network", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:55321");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    vi.stubEnv("VERCEL_ENV", "");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const res = await proxy(new NextRequest("http://localhost/account"));
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("proxy check header (R43: the page never refreshes)", () => {
  it("signed out: ok, and a client-sent value is overwritten", async () => {
    stubAvailable();
    const res = await proxy(new NextRequest("http://localhost/account", { headers: { "x-acct-check": "unreachable" } }));
    expect(forwarded(res)).toBe("ok");
  });

  it("a refresh that can't reach Supabase: unreachable, cookies untouched, client value overwritten", async () => {
    stubAvailable();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));
    // auth-js warns about the failed initial refresh (Next's console patch throws in Vitest).
    vi.spyOn(console, "warn").mockImplementation(() => {});
    // auth-js retries a network failure with backoff for up to 30 s; run that on a fake clock.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    try {
      const pending = proxy(new NextRequest("http://localhost/account", { headers: { cookie: `acct=${EXPIRED}`, "x-acct-check": "ok" } }));
      await vi.advanceTimersByTimeAsync(31_000);
      const res = await pending;
      expect(fetchSpy).toHaveBeenCalled();
      expect(String(fetchSpy.mock.calls[0][0])).toContain("grant_type=refresh_token");
      expect(forwarded(res)).toBe("unreachable");
      expect(res.headers.get("set-cookie") ?? "").not.toMatch(/(^|, )acct=/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a successful refresh: ok, rotated cookie written and forwarded", async () => {
    stubAvailable();
    const fresh = session("new-access", "new-refresh", Math.floor(Date.now() / 1000) + 3600);
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => (String(input).includes("grant_type=refresh_token") ? json(fresh) : json(USER)));
    const res = await proxy(new NextRequest("http://localhost/account", { headers: { cookie: `acct=${EXPIRED}` } }));
    expect(forwarded(res)).toBe("ok");
    expect(res.headers.get("set-cookie") ?? "").toMatch(/(^|, )acct=base64-/);
    expect(res.headers.get("x-middleware-request-cookie") ?? "").not.toContain(EXPIRED);
  });
});

describe("proxy clears the notice once shown", () => {
  it("a page load expires acct_notice but still forwards it to the page", async () => {
    stubAvailable();
    const res = await proxy(new NextRequest("http://localhost/account", { headers: { cookie: "acct_notice=google_failed" } }));
    const sc = res.headers.get("set-cookie") ?? "";
    expect(sc).toMatch(/acct_notice=;/);
    expect(sc).toMatch(/Max-Age=0/i);
    expect(sc).toMatch(/Path=\/account/);
    expect(sc).toMatch(/HttpOnly/i);
    expect(res.headers.get("x-middleware-request-cookie") ?? "").toContain("acct_notice=google_failed");
  });

  it("a Friends & groups load expires acct_notice but still forwards it", async () => {
    stubAvailable();
    const res = await proxy(new NextRequest("http://localhost/account/profiles", { headers: { cookie: "acct_notice=google_failed" } }));
    const sc = res.headers.get("set-cookie") ?? "";
    expect(sc).toMatch(/acct_notice=;/);
    expect(sc).toMatch(/Max-Age=0/i);
    expect(res.headers.get("x-middleware-request-cookie") ?? "").toContain("acct_notice=google_failed");
  });

  it("a My interests load leaves it for the account page", async () => {
    stubAvailable();
    const res = await proxy(new NextRequest("http://localhost/account/interests", { headers: { cookie: "acct_notice=deleted" } }));
    expect(res.headers.get("set-cookie") ?? "").not.toContain("acct_notice");
  });

  it("a My Plans load expires the notice", async () => {
    stubAvailable();
    const res = await proxy(new NextRequest("http://localhost/account/plans", { headers: { cookie: "acct_notice=plan_saved" } }));
    const sc = res.headers.get("set-cookie") ?? "";
    expect(sc).toMatch(/acct_notice=;/);
    expect(sc).toMatch(/Max-Age=0/i);
    const post = await proxy(new NextRequest("http://localhost/account/plans", { method: "POST", headers: { cookie: "acct_notice=plan_saved" } }));
    expect(post.headers.get("set-cookie") ?? "").not.toContain("acct_notice");
  });

  it("a Server Action POST leaves it", async () => {
    stubAvailable();
    const res = await proxy(new NextRequest("http://localhost/account", { method: "POST", headers: { cookie: "acct_notice=google_failed" } }));
    expect(res.headers.get("set-cookie") ?? "").not.toContain("acct_notice");
  });
});

describe("source scans", () => {
  it("the proxy logs nothing, redirects nowhere and stays off the data layer", () => {
    const s = read("./proxy.ts");
    expect(s).not.toContain("console.");
    expect(s).not.toContain("@/lib/db");
    expect(s).not.toContain("server-only");
    expect(s).not.toContain("redirect");
    expect(existsSync(src("./middleware.ts"))).toBe(false);
    expect(existsSync(src("../middleware.ts"))).toBe(false);
  });

  it("the server adapters log nothing and never read error details or provider tokens", () => {
    for (const p of ["./lib/auth/server.ts", "./lib/db/accounts.ts"]) {
      const s = read(p);
      expect(s, p).toContain('import "server-only"');
      expect(s, p).not.toContain("console.");
      // loadAccountView hands logEvent to the flow as its logger; the adapters never call it.
      expect(s, p).not.toMatch(/logEvent\s*\(/);
      expect(s, p).not.toContain("provider_token");
      expect(s, p).not.toMatch(/error\s*\.\s*(message|code|status|name)/);
      expect(s, p).not.toMatch(/\.error\s*\./);
      expect(s, p).not.toMatch(/\.error\?\./);
    }
  });
});
