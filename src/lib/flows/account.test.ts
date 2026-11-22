import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LogEvent } from "@/lib/core/log-event";
import type { UserCheck } from "@/lib/core/account";
import { handleDeleteAccount, handleGoogleCallback, handleGoogleStart, handleSignOut, loadAccount } from "./account";

const U = {
  id: "u-1",
  email: "ada@example.invalid",
  created_at: "2026-11-22T10:00:00Z",
  user_metadata: { full_name: "Ada" },
  app_metadata: { providers: ["google"] },
};
const CODE = "code-0f8e7c1a-2b3d";
const URL_ = "http://127.0.0.1:55321";
const GOOD = `${URL_}/auth/v1/authorize?provider=google&code_challenge=abc&code_challenge_method=s256&redirect_to=x`;
const EVIL = "https://evil.example/auth/v1/authorize?provider=google&code_challenge=a&code_challenge_method=s256";

let log: ReturnType<typeof vi.fn<(e: LogEvent) => void>>;
let spies: ReturnType<typeof vi.spyOn>[];
beforeEach(() => {
  log = vi.fn<(e: LogEvent) => void>();
  spies = (["warn", "error", "log"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
});
afterEach(() => {
  for (const s of spies) expect(s).not.toHaveBeenCalled();
  const text = JSON.stringify(log.mock.calls);
  for (const bad of ["u-1", "ada@", "code-", "Error", "ya29"]) expect(text).not.toContain(bad);
  vi.restoreAllMocks();
});

const user = (u = U): UserCheck => ({ kind: "user", user: u });

describe("loadAccount", () => {
  it("AT45: unavailable", async () => {
    const getUser = vi.fn();
    expect(await loadAccount({ available: false, proxyCheck: "ok", auth: { getUser }, notice: null, log })).toEqual({ kind: "unavailable" });
    expect(getUser).not.toHaveBeenCalled();
    expect(await loadAccount({ available: true, proxyCheck: "ok", auth: null, notice: null, log })).toEqual({ kind: "unavailable" });
  });
  it("AT9/AT31: signed in", async () => {
    const r = await loadAccount({ available: true, proxyCheck: "ok", auth: { getUser: async () => user() }, notice: null, log });
    expect(r).toEqual({
      kind: "signed_in",
      account: { email: "ada@example.invalid", name: "Ada", created: "22 November 2026", google: true, password: false },
    });
    expect(JSON.stringify(r)).not.toContain("u-1");
  });
  it("signed out", async () => {
    const auth = { getUser: async (): Promise<UserCheck> => ({ kind: "none" }) };
    expect(await loadAccount({ available: true, proxyCheck: "ok", auth, notice: null, log })).toEqual({ kind: "signed_out", googleFailed: false });
    expect(await loadAccount({ available: true, proxyCheck: "ok", auth, notice: "google_failed", log })).toEqual({ kind: "signed_out", googleFailed: true });
  });
  it("a broken user is signed out", async () => {
    const r = await loadAccount({ available: true, proxyCheck: "ok", auth: { getUser: async () => user({ ...U, email: null } as unknown as typeof U) }, notice: null, log });
    expect(r.kind).toBe("signed_out");
  });
  it("couldn't check: unreachable", async () => {
    const r = await loadAccount({ available: true, proxyCheck: "ok", auth: { getUser: async () => ({ kind: "unreachable" }) }, notice: "google_failed", log });
    expect(r).toEqual({ kind: "unreachable" });
    expect(log.mock.calls).toEqual([["account_check_failed"]]);
  });
  it("a revoked sign-in is signed out, not couldn't-check", async () => {
    const r = await loadAccount({ available: true, proxyCheck: "ok", auth: { getUser: async () => ({ kind: "none" }) }, notice: null, log });
    expect(r.kind).toBe("signed_out");
    expect(log).not.toHaveBeenCalled();
  });
  it("couldn't check: getUser throws", async () => {
    const r = await loadAccount({ available: true, proxyCheck: "ok", auth: { getUser: async () => { throw new Error("x"); } }, notice: null, log });
    expect(r).toEqual({ kind: "unreachable" });
  });
});

describe("loadAccount after deletion (AT31/R32)", () => {
  it.each([
    ["deleted", false],
    ["deleted_google", true],
  ] as const)("the %s notice shows the confirmation once signed out", async (notice, google) => {
    const r = await loadAccount({ available: true, proxyCheck: "ok", auth: { getUser: async () => ({ kind: "none" }) }, notice, log });
    expect(r).toEqual({ kind: "deleted", google });
  });
  it("survives Supabase being unreachable", async () => {
    const r = await loadAccount({ available: true, proxyCheck: "unreachable", auth: { getUser: vi.fn() }, notice: "deleted", log });
    expect(r).toEqual({ kind: "deleted", google: false });
  });
  it("a sign-in since then wins", async () => {
    const r = await loadAccount({ available: true, proxyCheck: "ok", auth: { getUser: async () => user() }, notice: "deleted_google", log });
    expect(r.kind).toBe("signed_in");
  });
  it("the Google failure notice doesn't show deleted", async () => {
    const r = await loadAccount({ available: true, proxyCheck: "ok", auth: { getUser: async () => ({ kind: "none" }) }, notice: "google_failed", log });
    expect(r).toEqual({ kind: "signed_out", googleFailed: true });
  });
});

describe("loadAccount never refreshes during render", () => {
  it.each([["unreachable"], [null], [""], ["OK"]])("R43: proxy check %j shows couldn't-check without asking Supabase", async (proxyCheck) => {
    const getUser = vi.fn(async (): Promise<UserCheck> => user());
    const r = await loadAccount({ available: true, proxyCheck, auth: { getUser }, notice: "google_failed", log });
    expect(r).toEqual({ kind: "unreachable" });
    expect(getUser).not.toHaveBeenCalled();
    expect(log.mock.calls).toEqual([["account_check_failed"]]);
  });
});

describe("handleGoogleStart", () => {
  const base = { available: true, redirectTo: "http://x/account/google/callback", supabaseUrl: URL_ };
  it("AT9: redirects to Supabase authorize", async () => {
    const startGoogle = vi.fn(async () => GOOD as string | null);
    expect(await handleGoogleStart({ ...base, auth: { startGoogle }, log })).toEqual({ kind: "redirect", to: GOOD });
    expect(startGoogle).toHaveBeenCalledWith(base.redirectTo);
  });
  it("AT15: start failure", async () => {
    const cases: (() => Promise<string | null>)[] = [async () => null, async () => { throw new Error("x"); }, async () => EVIL];
    for (const c of cases) {
      log.mockClear();
      expect(await handleGoogleStart({ ...base, auth: { startGoogle: c }, log })).toEqual({ kind: "failed" });
      expect(log.mock.calls).toEqual([["account_google_failed"]]);
    }
  });
  it("AT45: unavailable", async () => {
    const startGoogle = vi.fn();
    expect(await handleGoogleStart({ ...base, available: false, auth: { startGoogle }, log })).toEqual({ kind: "unavailable" });
    expect(await handleGoogleStart({ ...base, auth: null, log })).toEqual({ kind: "unavailable" });
    expect(startGoogle).not.toHaveBeenCalled();
  });
});

describe("handleGoogleCallback", () => {
  function mk(over: Partial<{ exchangeCode: () => Promise<boolean>; refresh: () => Promise<boolean>; signOut: () => Promise<boolean>; clearCookies: () => Promise<void> }> = {}) {
    const auth = {
      exchangeCode: vi.fn(over.exchangeCode ?? (async () => true)),
      refresh: vi.fn(over.refresh ?? (async () => true)),
      signOut: vi.fn(over.signOut ?? (async () => true)),
    };
    const clearCookies = vi.fn(over.clearCookies ?? (async () => {}));
    return { auth, clearCookies, deps: { available: true, auth, hasVerifier: true, clearCookies, log } };
  }
  it("AT9/AT17: exchange then refresh", async () => {
    const m = mk();
    expect(await handleGoogleCallback(m.deps, CODE)).toEqual({ kind: "signed_in" });
    expect(m.auth.exchangeCode).toHaveBeenCalledWith(CODE);
    expect(m.auth.exchangeCode.mock.invocationCallOrder[0]).toBeLessThan(m.auth.refresh.mock.invocationCallOrder[0]);
    expect(m.auth.signOut).not.toHaveBeenCalled();
    expect(m.clearCookies).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
  const boom = async (): Promise<boolean> => { throw new Error("x"); };
  const cases: [string, unknown, NonNullable<Parameters<typeof mk>[0]>][] = [
    ["null code", null, {}],
    ["empty", "", {}],
    ["short", "short", {}],
    ["spaces", "bad code with spaces", {}],
    ["exchange false", CODE, { exchangeCode: async () => false }],
    ["exchange rejects", CODE, { exchangeCode: boom }],
    ["refresh false", CODE, { refresh: async () => false }],
    ["refresh rejects", CODE, { refresh: boom }],
  ];
  it.each(cases)("AT13/AT15: failure is the same: %s", async (_n, code, over = {}) => {
    const m = mk(over);
    expect(await handleGoogleCallback(m.deps, code)).toEqual({ kind: "failed" });
    expect(m.auth.signOut).toHaveBeenCalledTimes(1);
    expect(m.auth.signOut).toHaveBeenCalledWith("local");
    expect(m.clearCookies).toHaveBeenCalledTimes(1);
    expect(log.mock.calls).toEqual([["account_google_failed"]]);
    if (!over.exchangeCode && !over.refresh) expect(m.auth.exchangeCode).not.toHaveBeenCalled();
  });
  it.each([
    ["no code", null],
    ["error only (cancelled)", ""],
    ["forged plausible code", CODE],
  ])("logout CSRF: without a verifier, an existing sign-in is untouched: %s", async (_n, code) => {
    const m = mk();
    expect(await handleGoogleCallback({ ...m.deps, hasVerifier: false }, code)).toEqual({ kind: "failed" });
    expect(m.auth.exchangeCode).not.toHaveBeenCalled();
    expect(m.auth.refresh).not.toHaveBeenCalled();
    expect(m.auth.signOut).not.toHaveBeenCalled();
    expect(m.clearCookies).not.toHaveBeenCalled();
    expect(log.mock.calls).toEqual([["account_google_failed"]]);
  });
  it("AT13a: a failed completion after Google approved deletes nothing", async () => {
    const m = mk({ exchangeCode: async () => false });
    // @ts-expect-error the callback deps have no deleteUser
    const deps: Parameters<typeof handleGoogleCallback>[0] = { ...m.deps, deleteUser: vi.fn() };
    expect(await handleGoogleCallback(deps, CODE)).toEqual({ kind: "failed" });
    expect(m.auth.signOut).toHaveBeenCalledWith("local");
    expect(m.clearCookies).toHaveBeenCalled();
    const src = readFileSync("src/lib/flows/account.ts", "utf8");
    const body = src.slice(src.indexOf("export async function handleGoogleCallback"), src.indexOf("export async function handleSignOut"));
    expect(body).not.toMatch(/delete/i);
  });
  it("failure survives cleanup errors", async () => {
    const m = mk({ exchangeCode: async () => false, signOut: boom, clearCookies: async () => { throw new Error("x"); } });
    expect(await handleGoogleCallback(m.deps, CODE)).toEqual({ kind: "failed" });
  });
  it("AT45: unavailable", async () => {
    const m = mk();
    expect(await handleGoogleCallback({ ...m.deps, available: false }, CODE)).toEqual({ kind: "unavailable" });
    expect(await handleGoogleCallback({ ...m.deps, auth: null }, CODE)).toEqual({ kind: "unavailable" });
    expect(m.auth.exchangeCode).not.toHaveBeenCalled();
    expect(m.auth.signOut).not.toHaveBeenCalled();
    expect(m.clearCookies).not.toHaveBeenCalled();
  });
  it("AT14: takes only the code", () => {
    expect(handleGoogleCallback.length).toBe(2);
    expect(readFileSync("src/lib/flows/account.ts", "utf8")).not.toContain("error_description");
  });
});

describe("handleSignOut", () => {
  it("AT29: local", async () => {
    const signOut = vi.fn(async () => true);
    expect(await handleSignOut({ auth: { signOut }, log }, "local")).toEqual({ ok: true });
    expect(signOut).toHaveBeenCalledWith("local");
    expect(log).not.toHaveBeenCalled();
  });
  it("AT30: global", async () => {
    const signOut = vi.fn(async () => true);
    await handleSignOut({ auth: { signOut }, log }, "global");
    expect(signOut).toHaveBeenCalledWith("global");
  });
  it("AT29a/R42: failure keeps the sign-in", async () => {
    for (const scope of ["local", "global"] as const) {
      for (const fail of [async () => false, async (): Promise<boolean> => { throw new Error("x"); }]) {
        log.mockClear();
        expect(await handleSignOut({ auth: { signOut: fail }, log }, scope)).toEqual({ ok: false });
        expect(log.mock.calls).toEqual([["account_sign_out_failed"]]);
      }
      expect(await handleSignOut({ auth: { signOut: async () => true }, log }, scope)).toEqual({ ok: true });
    }
  });
  it("no auth", async () => {
    expect(await handleSignOut({ auth: null, log }, "local")).toEqual({ ok: true });
  });
});

describe("handleDeleteAccount", () => {
  const mk = (r: () => Promise<UserCheck>, over: { deleteUser?: () => Promise<boolean>; clearCookies?: () => Promise<void> } = {}) => {
    const deleteUser = vi.fn(over.deleteUser ?? (async () => true));
    const clearCookies = vi.fn(over.clearCookies ?? (async () => {}));
    return { deleteUser, clearCookies, deps: { auth: { getUser: r }, deleteUser, clearCookies, log } };
  };
  it("AT34: deletes the caller's own user", async () => {
    const m = mk(async () => user());
    expect(await handleDeleteAccount(m.deps)).toEqual({ kind: "deleted", google: true });
    expect(m.deleteUser).toHaveBeenCalledTimes(1);
    expect(m.deleteUser).toHaveBeenCalledWith("u-1");
    expect(m.clearCookies).toHaveBeenCalledTimes(1);
    expect(m.deleteUser.mock.invocationCallOrder[0]).toBeLessThan(m.clearCookies.mock.invocationCallOrder[0]);
  });
  it("AT35: password account", async () => {
    const m = mk(async () => user({ ...U, app_metadata: { providers: ["email"] } }));
    expect(await handleDeleteAccount(m.deps)).toEqual({ kind: "deleted", google: false });
  });
  it("AT38: deletion fails → nothing removed", async () => {
    for (const d of [async () => false, async (): Promise<boolean> => { throw new Error("x"); }]) {
      log.mockClear();
      const m = mk(async () => user(), { deleteUser: d });
      expect(await handleDeleteAccount(m.deps)).toEqual({ kind: "failed" });
      expect(m.clearCookies).not.toHaveBeenCalled();
      expect(log.mock.calls).toEqual([["account_delete_failed"]]);
    }
  });
  it("signed out", async () => {
    const m = mk(async () => ({ kind: "none" }));
    expect(await handleDeleteAccount(m.deps)).toEqual({ kind: "signed_out" });
    expect(m.deleteUser).not.toHaveBeenCalled();
  });
  it("couldn't check: delete while unreachable", async () => {
    for (const r of [async (): Promise<UserCheck> => ({ kind: "unreachable" }), async (): Promise<UserCheck> => { throw new Error("x"); }]) {
      log.mockClear();
      const m = mk(r);
      expect(await handleDeleteAccount(m.deps)).toEqual({ kind: "failed" });
      expect(m.deleteUser).not.toHaveBeenCalled();
      expect(m.clearCookies).not.toHaveBeenCalled();
      expect(log.mock.calls).toEqual([["account_check_failed"]]);
    }
  });
  it("cookie clearing error after delete is still deleted", async () => {
    const m = mk(async () => user(), { clearCookies: async () => { throw new Error("x"); } });
    expect(await handleDeleteAccount(m.deps)).toEqual({ kind: "deleted", google: true });
  });
});
