import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import nextConfig from "../next.config";
import { config, proxy } from "./proxy";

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
      "/accounts",
      "/accountx",
      "/_next/static/chunk.js",
    ]) {
      expect(matches(url), url).toBe(false);
    }
  });

  it("matcher is exactly one path", () => {
    expect(config.matcher).toEqual(["/account"]);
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
      // loadAccountView hands logEvent to the T07 flow as its logger; the adapters never call it.
      expect(s, p).not.toMatch(/logEvent\s*\(/);
      expect(s, p).not.toContain("provider_token");
      expect(s, p).not.toMatch(/error\s*\.\s*(message|code|status|name)/);
      expect(s, p).not.toMatch(/\.error\s*\./);
      expect(s, p).not.toMatch(/\.error\?\./);
    }
  });
});
