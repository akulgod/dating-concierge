import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UserCheck } from "@/lib/core/account";
import type { LogEvent } from "@/lib/core/log-event";
import { handleAskFriend, handleLinkRow } from "./profile-links";

const U = {
  id: "u-1",
  email: "ada@example.invalid",
  created_at: "2026-11-22T10:00:00Z",
  user_metadata: { full_name: "Ada" },
  app_metadata: { providers: ["email"] },
};
const ID = "6f1c1f0e-5f0a-4c1e-9a53-0d6a3f1d2b7a";
const OTHER = "0b9a8f6e-1d2c-4b3a-8e7f-123456789abc";
const RANDOM = "11111111-2222-4333-8444-555555555555";

let log: ReturnType<typeof vi.fn<(e: LogEvent) => void>>;
let spies: ReturnType<typeof vi.spyOn>[];
beforeEach(() => {
  log = vi.fn<(e: LogEvent) => void>();
  spies = (["warn", "error", "log"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
});
afterEach(() => {
  for (const s of spies) expect(s).not.toHaveBeenCalled();
  const text = JSON.stringify(log.mock.calls);
  for (const bad of ["u-1", "Sam", "sam", "CODE", "HASH", "boom", "Error"]) expect(text).not.toContain(bad);
  vi.restoreAllMocks();
});

const user = (): UserCheck => ({ kind: "user", user: U });
const signedIn = () => ({ getUser: vi.fn(async () => user()) });
const loggedNames = () => log.mock.calls.map((c) => c[0]);
const newCode = () => vi.fn(() => ({ code: "CODEabc123XYZ", hash: "HASH123" }));

describe("handleAskFriend", () => {
  const mk = (ask: ReturnType<typeof vi.fn>, auth: { getUser: () => Promise<UserCheck> } | null = signedIn()) => {
    const nc = newCode();
    return { nc, deps: { available: true, auth, newCode: nc, ask: ask as never, log } };
  };

  it("AT1 ask returns the code once", async () => {
    const ask = vi.fn(async () => "created" as const);
    const { nc, deps } = mk(ask);
    expect(await handleAskFriend(deps, { name: "Sam" })).toEqual({ kind: "asked", name: "Sam", code: "CODEabc123XYZ" });
    expect(ask).toHaveBeenCalledWith("u-1", { name: "Sam", key: "sam", hash: "HASH123" });
    expect(nc).toHaveBeenCalledTimes(1);
  });
  it("AT2 names", async () => {
    const ask = vi.fn(async () => "created" as const);
    const auth = signedIn();
    const { nc, deps } = mk(ask, auth);
    expect(await handleAskFriend(deps, { name: "  Sam  " })).toMatchObject({ kind: "asked", name: "Sam" });
    expect(await handleAskFriend(deps, { name: "Zoë" })).toMatchObject({ kind: "asked", name: "Zoë" });
    ask.mockClear();
    auth.getUser.mockClear();
    nc.mockClear();
    for (const name of ["sam@x.io", "Sam 0712345", "a".repeat(31)]) {
      expect(await handleAskFriend(deps, { name })).toEqual({ kind: "name_invalid" });
    }
    expect(auth.getUser).not.toHaveBeenCalled();
    expect(nc).not.toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
    const dup = mk(vi.fn(async () => "duplicate" as const));
    expect(await handleAskFriend(dup.deps, { name: "Sam" })).toEqual({ kind: "name_taken" });
  });
  it("AT3 limits", async () => {
    const w = mk(vi.fn(async () => "waiting_limit" as const));
    expect(await handleAskFriend(w.deps, { name: "Sam" })).toEqual({ kind: "waiting_limit" });
    const l = mk(vi.fn(async () => "limit" as const));
    expect(await handleAskFriend(l.deps, { name: "Sam" })).toEqual({ kind: "limit" });
  });
  it("AT23 failure logs only the fixed name", async () => {
    const { deps } = mk(
      vi.fn(async () => {
        throw new Error("duplicate key … Sam CODEabc");
      }),
    );
    expect(await handleAskFriend(deps, { name: "Sam" })).toEqual({ kind: "failed" });
    expect(loggedNames()).toEqual(["profile_link_create_failed"]);
  });
  it("signed out / unavailable / unreachable", async () => {
    const ask = vi.fn();
    const none = { getUser: async (): Promise<UserCheck> => ({ kind: "none" }) };
    expect(await handleAskFriend(mk(ask, none).deps, { name: "Sam" })).toEqual({ kind: "signed_out" });
    expect(await handleAskFriend(mk(ask, null).deps, { name: "Sam" })).toEqual({ kind: "signed_out" });
    expect(await handleAskFriend({ ...mk(ask).deps, available: false }, { name: "Sam" })).toEqual({ kind: "signed_out" });
    const boom = {
      getUser: async (): Promise<UserCheck> => {
        throw new Error("x");
      },
    };
    expect(await handleAskFriend(mk(ask, boom).deps, { name: "Sam" })).toEqual({ kind: "failed" });
    expect(ask).not.toHaveBeenCalled();
    expect(loggedNames()).toEqual(["account_check_failed"]);
  });
  it("user id only from the sign-in", async () => {
    const ask = vi.fn(async (..._a: unknown[]) => "created" as const);
    await handleAskFriend(mk(ask).deps, { name: "Sam", user_id: "evil" } as never);
    expect(ask.mock.calls[0][0]).toBe("u-1");
  });
});

describe("handleLinkRow", () => {
  const mk = (over: Record<string, unknown> = {}, auth: { getUser: () => Promise<UserCheck> } | null = signedIn()) => {
    const d = {
      available: true,
      auth,
      newCode: newCode(),
      renew: vi.fn(async () => "renewed" as const),
      stop: vi.fn(async () => "stopped" as const),
      rename: vi.fn(async () => "renamed" as const),
      log,
      ...over,
    };
    return d as typeof d & Parameters<typeof handleLinkRow>[0];
  };

  it("AT6 new link", async () => {
    const d = mk();
    expect(await handleLinkRow(d, { op: "new_link", id: ID, name: null })).toEqual({ kind: "linked", code: "CODEabc123XYZ" });
    expect(d.renew).toHaveBeenCalledWith("u-1", ID, "HASH123");
  });
  it("AT6 stop link", async () => {
    const d = mk();
    expect(await handleLinkRow(d, { op: "stop_link", id: ID, name: null })).toEqual({ kind: "stopped" });
    expect(d.stop).toHaveBeenCalledWith("u-1", ID);
    expect(d.newCode).not.toHaveBeenCalled();
  });
  it("rename", async () => {
    const d = mk();
    expect(await handleLinkRow(d, { op: "rename", id: ID, name: "Sammy" })).toEqual({ kind: "renamed" });
    expect(d.rename).toHaveBeenCalledWith("u-1", ID, { name: "Sammy", key: "sammy" });
    const dup = mk({ rename: vi.fn(async () => "duplicate" as const) });
    expect(await handleLinkRow(dup, { op: "rename", id: ID, name: "Sammy" })).toEqual({ kind: "name_taken" });
    const auth = signedIn();
    const bad = mk({}, auth);
    expect(await handleLinkRow(bad, { op: "rename", id: ID, name: "a@b.co" })).toEqual({ kind: "name_invalid" });
    expect(auth.getUser).not.toHaveBeenCalled();
  });
  it("AT27 another account's row equals a random id", async () => {
    const d = mk({
      renew: vi.fn(async () => "not_found" as const),
      stop: vi.fn(async () => "not_found" as const),
      rename: vi.fn(async () => "not_found" as const),
    });
    for (const id of [OTHER, RANDOM]) {
      for (const op of ["new_link", "stop_link", "rename"]) {
        expect(await handleLinkRow(d, { op, id, name: "Sammy" })).toEqual({ kind: "not_found" });
      }
    }
    d.renew.mockClear();
    d.stop.mockClear();
    d.rename.mockClear();
    for (const op of ["new_link", "stop_link", "rename"]) {
      expect(await handleLinkRow(d, { op, id: "x", name: "Sammy" })).toEqual({ kind: "not_found" });
    }
    expect(d.renew).not.toHaveBeenCalled();
    expect(d.stop).not.toHaveBeenCalled();
    expect(d.rename).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
  it("unknown op", async () => {
    const auth = signedIn();
    expect(await handleLinkRow(mk({}, auth), { op: "edit", id: ID, name: null })).toEqual({ kind: "failed" });
    expect(auth.getUser).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
  it("AT23 failures", async () => {
    const boom = async () => {
      throw new Error("boom Sam");
    };
    const d = mk({ renew: boom, stop: boom, rename: boom });
    expect(await handleLinkRow(d, { op: "new_link", id: ID, name: null })).toEqual({ kind: "failed" });
    expect(loggedNames()).toEqual(["profile_link_create_failed"]);
    log.mockClear();
    expect(await handleLinkRow(d, { op: "stop_link", id: ID, name: null })).toEqual({ kind: "failed" });
    expect(loggedNames()).toEqual(["profiles_save_failed"]);
    log.mockClear();
    expect(await handleLinkRow(d, { op: "rename", id: ID, name: "Sammy" })).toEqual({ kind: "failed" });
    expect(loggedNames()).toEqual(["profiles_save_failed"]);
  });
  it("signed out", async () => {
    const none = { getUser: async (): Promise<UserCheck> => ({ kind: "none" }) };
    const d = mk({}, none);
    expect(await handleLinkRow(d, { op: "stop_link", id: ID, name: null })).toEqual({ kind: "signed_out" });
    expect(await handleLinkRow(mk({}, null), { op: "stop_link", id: ID, name: null })).toEqual({ kind: "signed_out" });
    expect(d.stop).not.toHaveBeenCalled();
  });
});
