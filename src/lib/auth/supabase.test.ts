import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountCookiesOf, makeAccountClient, timedFetch } from "./supabase";
import { accountEnv } from "./env";
import { classifyAuthError, isAccountCookie, isAuthorizeUrl } from "@/lib/core/account";

const URL_ = "http://127.0.0.1:55321";
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", URL_);
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL_ENV", "");
  fetchMock = vi.fn(() => {
    throw new Error("network attempted");
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// Node's AbortSignal.timeout uses an internal timer that fake timers don't drive.
function fakeTimeout() {
  vi.useFakeTimers();
  vi.spyOn(AbortSignal, "timeout").mockImplementation((ms: number) => {
    const c = new AbortController();
    setTimeout(() => c.abort(new DOMException("timeout", "TimeoutError")), ms);
    return c.signal;
  });
}

async function startOAuth() {
  const jar = { getAll: () => [], setAll: vi.fn() };
  const c = makeAccountClient(jar)!;
  const r = await c.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: "http://localhost:3000/account/google/callback", skipBrowserRedirect: true },
  });
  return { jar, r };
}
const written = (jar: { setAll: ReturnType<typeof vi.fn> }) =>
  jar.setAll.mock.calls.flatMap((call) => call[0] as { name: string; value: string; options: Record<string, unknown> }[]);

describe("account client", () => {
  it("AT28: the PKCE verifier cookie is account-scoped and httpOnly", async () => {
    const { jar, r } = await startOAuth();
    expect(r.error).toBeNull();
    expect(isAuthorizeUrl(r.data.url!, URL_)).toBe(true);
    expect(jar.setAll).toHaveBeenCalled();
    const v = written(jar).find((c) => c.name === "acct-code-verifier");
    expect(v).toBeDefined();
    expect(typeof v!.options.maxAge).toBe("number");
    expect(v!.options).toEqual({ path: "/account", httpOnly: true, sameSite: "lax", secure: true, maxAge: v!.options.maxAge });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AT27: long browser lifetime", async () => {
    const { jar } = await startOAuth();
    const v = written(jar).find((c) => c.name === "acct-code-verifier")!;
    expect(v.options.maxAge as number).toBeGreaterThanOrEqual(399 * 24 * 3600);
  });

  it("every written cookie is an account cookie", async () => {
    const { jar } = await startOAuth();
    const names = written(jar).map((c) => c.name);
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) expect(isAccountCookie(n)).toBe(true);
  });

  it("getAll hides other cookies", () => {
    const out = accountCookiesOf([
      { name: "p_123", value: "x" },
      { name: "acct", value: "a" },
      { name: "acct_notice", value: "google_failed" },
      { name: "acct.0", value: "b" },
    ]);
    expect(out.map((c) => c.name)).toEqual(["acct", "acct.0"]);
  });

  it("AT29b: auth calls time out", async () => {
    fakeTimeout();
    const hang = (_i: unknown, init?: RequestInit) =>
      new Promise((_res, rej) => init?.signal?.addEventListener("abort", () => rej(init.signal!.reason)));
    vi.stubGlobal("fetch", vi.fn(hang));
    const p = timedFetch("http://x.test");
    const assertion = expect(p).rejects.toBeDefined();
    await vi.advanceTimersByTimeAsync(5000);
    await assertion;

    const ctl = new AbortController();
    const p2 = timedFetch("http://x.test", { signal: ctl.signal });
    const a2 = expect(p2).rejects.toBeDefined();
    ctl.abort();
    await a2;
  });

  it("AT29b: a hung getUser is classified unreachable", async () => {
    fakeTimeout();
    const hang = (_i: unknown, init?: RequestInit) =>
      new Promise((_res, rej) => init?.signal?.addEventListener("abort", () => rej(init.signal!.reason)));
    vi.stubGlobal("fetch", vi.fn(hang));
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "u", exp: 4102444800, aud: "authenticated", role: "authenticated" })}.sig`;
    const session = { access_token: jwt, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4102444800, user: { id: "u" } };
    const jar = { getAll: () => [{ name: "acct", value: JSON.stringify(session) }], setAll: vi.fn() };
    const c = makeAccountClient(jar)!;
    const p = c.auth.getUser();
    await vi.advanceTimersByTimeAsync(5000);
    const res = await p;
    expect(res.error).toBeTruthy();
    expect(classifyAuthError(res.error)).toBe("unreachable");
  });

  it("AT45: unavailable on preview or without a key", () => {
    const jar = { getAll: () => [], setAll: vi.fn() };
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(makeAccountClient(jar)).toBeNull();
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "");
    expect(makeAccountClient(jar)).toBeNull();
  });

  it("accountEnv reads at call time", () => {
    expect(accountEnv().url).toBe(URL_);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://other.test");
    vi.stubEnv("NODE_ENV", "development");
    const e = accountEnv();
    expect(e.url).toBe("http://other.test");
    expect(e.secure).toBe(false);
  });
});
