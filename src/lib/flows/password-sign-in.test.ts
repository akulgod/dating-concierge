import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { handlePasswordSignIn, type PasswordSignInDeps } from "./password-sign-in";

const VALID = { email: " Tester@Example.invalid ", password: "correct horse battery" };

let t = 0;
let signInLatency = 0;
let spies: MockInstance[] = [];

function make(over: Partial<PasswordSignInDeps> = {}) {
  const deps = {
    available: true,
    signIn: vi.fn(async () => {
      t += signInLatency;
      return "ok" as const;
    }),
    beginAttempt: vi.fn(async () => 7 as number | null),
    forgetAttempt: vi.fn(async () => {}),
    keyFor: (e: string) => "k:" + e,
    now: () => t,
    sleep: vi.fn(async (ms: number) => {
      t += ms;
    }),
    log: vi.fn() as ReturnType<typeof vi.fn> & PasswordSignInDeps["log"],
    ...over,
  } as PasswordSignInDeps & { log: ReturnType<typeof vi.fn>; sleep: ReturnType<typeof vi.fn>; signIn: ReturnType<typeof vi.fn> };
  return deps;
}

beforeEach(() => {
  t = 0;
  signInLatency = 0;
  spies = (["log", "warn", "error", "info", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
});

let current: ReturnType<typeof make> | null = null;
afterEach(() => {
  for (const s of spies) expect(s).not.toHaveBeenCalled();
  spies.forEach((s) => s.mockRestore());
  if (current) {
    const logged = JSON.stringify(current.log.mock.calls);
    for (const bad of ["tester", "example", "correct horse", "Error"]) expect(logged).not.toContain(bad);
  }
  current = null;
});

function use(over: Partial<PasswordSignInDeps> = {}) {
  current = make(over);
  return current;
}

describe("handlePasswordSignIn", () => {
  it("AT19: success", async () => {
    const d = use();
    expect(await handlePasswordSignIn(d, VALID)).toStrictEqual({ ok: true });
    expect(d.signIn).toHaveBeenCalledTimes(1);
    expect(d.signIn).toHaveBeenCalledWith("tester@example.invalid", "correct horse battery");
    expect(d.beginAttempt).toHaveBeenCalledWith("k:tester@example.invalid");
    expect(d.forgetAttempt).toHaveBeenCalledWith(7);
    expect(d.sleep).not.toHaveBeenCalled();
    expect(d.log).not.toHaveBeenCalled();
  });

  it("AT21: wrong password / unknown email / Google-only account", async () => {
    const d = use({ signIn: vi.fn(async () => "invalid" as const) });
    expect(await handlePasswordSignIn(d, VALID)).toStrictEqual({ ok: false });
    expect(d.log).toHaveBeenCalledTimes(1);
    expect(d.log).toHaveBeenCalledWith("account_password_failed");
    expect(d.forgetAttempt).not.toHaveBeenCalled();
  });

  it("AT21: signIn throws: same failure, not counted", async () => {
    const d = use({ signIn: vi.fn(async () => { throw new Error("tester@example.invalid secret"); }) });
    expect(await handlePasswordSignIn(d, VALID)).toStrictEqual({ ok: false });
    expect(d.forgetAttempt).toHaveBeenCalledWith(7);
  });

  it("Supabase unreachable: same failure and padding, attempt forgotten", async () => {
    const d = use({ signIn: vi.fn(async () => "unreachable" as const) });
    expect(await handlePasswordSignIn(d, VALID)).toStrictEqual({ ok: false });
    expect(t).toBe(1000);
    expect(d.forgetAttempt).toHaveBeenCalledTimes(1);
    expect(d.forgetAttempt).toHaveBeenCalledWith(7);
    expect(d.log.mock.calls).toEqual([["account_password_unreachable"]]);
  });

  it("Supabase unreachable and forget fails: still the same failure", async () => {
    const d = use({ signIn: vi.fn(async () => "unreachable" as const), forgetAttempt: vi.fn(async () => { throw new Error("x"); }) });
    expect(await handlePasswordSignIn(d, VALID)).toStrictEqual({ ok: false });
    expect(d.log.mock.calls).toEqual([["account_attempts_failed"], ["account_password_unreachable"]]);
  });

  it.each([
    { email: "tester@example.invalid", password: "" },
    { email: "nope", password: "x" },
    { email: null, password: "x" },
    { email: "tester@example.invalid", password: 42 },
    {},
  ])("AT21: invalid input %j", async (input) => {
    const d = use();
    expect(await handlePasswordSignIn(d, input as { email: unknown; password: unknown })).toStrictEqual({ ok: false });
    expect(d.beginAttempt).not.toHaveBeenCalled();
    expect(d.signIn).not.toHaveBeenCalled();
    expect(d.log).not.toHaveBeenCalled();
  });

  it("AT44: limited", async () => {
    const d = use({ beginAttempt: vi.fn(async () => null) });
    expect(await handlePasswordSignIn(d, VALID)).toStrictEqual({ ok: false });
    expect(d.signIn).not.toHaveBeenCalled();
    expect(d.log).toHaveBeenCalledTimes(1);
    expect(d.log).toHaveBeenCalledWith("account_password_limited");
  });

  it("attempt storage failure fails closed", async () => {
    const d = use({ beginAttempt: vi.fn(async () => { throw new Error("db tester@example.invalid"); }) });
    expect(await handlePasswordSignIn(d, VALID)).toStrictEqual({ ok: false });
    expect(d.signIn).not.toHaveBeenCalled();
    expect(d.log).toHaveBeenCalledWith("account_attempts_failed");
  });

  it("forget failure keeps the success", async () => {
    const d = use({ forgetAttempt: vi.fn(async () => { throw new Error("x"); }) });
    expect(await handlePasswordSignIn(d, VALID)).toStrictEqual({ ok: true });
    expect(d.log).toHaveBeenCalledWith("account_attempts_failed");
  });

  it("AT45: unavailable", async () => {
    const d = use({ available: false });
    expect(await handlePasswordSignIn(d, VALID)).toStrictEqual({ ok: false });
    expect(d.signIn).not.toHaveBeenCalled();
    expect(d.beginAttempt).not.toHaveBeenCalled();
    expect(d.forgetAttempt).not.toHaveBeenCalled();
    expect(d.log).not.toHaveBeenCalled();
  });

  it("AT22: every failure looks the same", async () => {
    const runs: Array<[Partial<PasswordSignInDeps>, number, unknown?]> = [
      [{ signIn: undefined }, 120],
      [{ signIn: undefined }, 5],
      [{ signIn: vi.fn(async () => { t += 30; return "unreachable" as const; }) }, 30],
      [{ beginAttempt: vi.fn(async () => null) }, 0],
      [{}, 0, { email: "nope", password: "x" }],
      [{ available: false }, 0],
    ];
    for (const [i, [over, latency, input]] of runs.entries()) {
      t = 0;
      signInLatency = latency;
      const o = { ...over };
      if (i < 2) o.signIn = vi.fn(async () => { t += latency; return "invalid" as const; });
      else if (!over.signIn) delete o.signIn;
      const d = use(o);
      const start = t;
      const r = await handlePasswordSignIn(d, (input ?? VALID) as { email: unknown; password: unknown });
      expect(r).toStrictEqual({ ok: false });
      expect(Object.keys(r)).toEqual(["ok"]);
      expect(t - start).toBe(1000);
    }
  });

  it("slow failures aren't padded further", async () => {
    signInLatency = 1500;
    const d = use({ signIn: vi.fn(async () => { t += 1500; return "invalid" as const; }) });
    await handlePasswordSignIn(d, VALID);
    expect(t).toBe(1500);
    expect(d.sleep).toHaveBeenCalledWith(0);
  });

  it("results are fresh objects", async () => {
    const d = use({ available: false });
    const a = await handlePasswordSignIn(d, VALID);
    const b = await handlePasswordSignIn(d, VALID);
    expect(a).toStrictEqual(b);
    expect(a).not.toBe(b);
  });
});
