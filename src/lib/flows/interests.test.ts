import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LogEvent } from "@/lib/core/log-event";
import type { UserCheck } from "@/lib/core/account";
import { INTEREST_IDS, type InterestId } from "@/lib/core/interests";
import { handleSaveInterests, loadInterests } from "./interests";

const U = {
  id: "u-1",
  email: "ada@example.invalid",
  created_at: "2026-11-22T10:00:00Z",
  user_metadata: { full_name: "Ada" },
  app_metadata: { providers: ["email"] },
};
const Y = { ...U, id: "u-2", email: "yan@example.invalid" };

let log: ReturnType<typeof vi.fn<(e: LogEvent) => void>>;
let spies: ReturnType<typeof vi.spyOn>[];
beforeEach(() => {
  log = vi.fn<(e: LogEvent) => void>();
  spies = (["warn", "error", "log"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
});
afterEach(() => {
  for (const s of spies) expect(s).not.toHaveBeenCalled();
  const text = JSON.stringify(log.mock.calls);
  for (const bad of ["u-1", "u-2", "ada@", "eat", "coffee", "Error"]) expect(text).not.toContain(bad);
  vi.restoreAllMocks();
});

const user = (u = U): UserCheck => ({ kind: "user", user: u });
const loggedNames = () => log.mock.calls.map((c) => c[0]);

describe("loadInterests", () => {
  const base = () => ({ available: true, proxyCheck: "ok" as string | null, log });

  it("AT8: unavailable calls nothing", async () => {
    const getUser = vi.fn();
    const read = vi.fn();
    expect(await loadInterests({ ...base(), available: false, auth: { getUser }, read })).toEqual({ kind: "unavailable" });
    expect(await loadInterests({ ...base(), auth: null, read })).toEqual({ kind: "unavailable" });
    expect(getUser).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });
  it("AT12: proxy unreachable never calls getUser", async () => {
    for (const proxyCheck of ["unreachable", null]) {
      log.mockClear();
      const getUser = vi.fn();
      const read = vi.fn();
      expect(await loadInterests({ ...base(), proxyCheck, auth: { getUser }, read })).toEqual({ kind: "unreachable" });
      expect(getUser).not.toHaveBeenCalled();
      expect(read).not.toHaveBeenCalled();
      expect(loggedNames()).toEqual(["account_check_failed"]);
    }
  });
  it("AT12: getUser unreachable", async () => {
    for (const getUser of [async (): Promise<UserCheck> => ({ kind: "unreachable" }), async (): Promise<UserCheck> => { throw new Error("x"); }]) {
      log.mockClear();
      const read = vi.fn();
      expect(await loadInterests({ ...base(), auth: { getUser }, read })).toEqual({ kind: "unreachable" });
      expect(read).not.toHaveBeenCalled();
      expect(loggedNames()).toEqual(["account_check_failed"]);
    }
  });
  it("AT7: signed out", async () => {
    const read = vi.fn();
    expect(await loadInterests({ ...base(), auth: { getUser: async () => ({ kind: "none" }) }, read })).toEqual({ kind: "signed_out" });
    const broken = { ...U, email: null } as unknown as typeof U;
    expect(await loadInterests({ ...base(), auth: { getUser: async () => user(broken) }, read })).toEqual({ kind: "signed_out" });
    expect(read).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
  it("AT1: nothing saved", async () => {
    const read = vi.fn(async () => null);
    expect(await loadInterests({ ...base(), auth: { getUser: async () => user() }, read })).toEqual({ kind: "signed_in", selected: [] });
    expect(read).toHaveBeenCalledWith("u-1");
  });
  it("AT2: saved set reloads", async () => {
    const r = await loadInterests({ ...base(), auth: { getUser: async () => user() }, read: async () => ["eat", "coffee", "games"] });
    expect(r).toEqual({ kind: "signed_in", selected: ["eat", "coffee", "games"] });
  });
  it("AT14: stored retired value", async () => {
    const r = await loadInterests({ ...base(), auth: { getUser: async () => user() }, read: async () => ["eat", "nightclubs"] });
    expect(r).toEqual({ kind: "signed_in", selected: ["eat"] });
  });
  it("AT11: reads only the caller's row", async () => {
    const rows: Record<string, string[]> = { "u-1": ["eat"], "u-2": ["parks"] };
    const read = vi.fn(async (id: string) => rows[id] ?? null);
    const r = await loadInterests({ ...base(), auth: { getUser: async () => user() }, read });
    expect(r).toEqual({ kind: "signed_in", selected: ["eat"] });
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith("u-1");
  });
  it("P4: read fails shows load_failed", async () => {
    const read = async () => {
      throw new Error("boom u-1");
    };
    expect(await loadInterests({ ...base(), auth: { getUser: async () => user() }, read })).toEqual({ kind: "load_failed" });
    expect(loggedNames()).toEqual(["interests_load_failed"]);
  });
});

describe("handleSaveInterests", () => {
  let store: Record<string, string[]>;
  let write: ReturnType<typeof vi.fn<(id: string, ids: readonly InterestId[]) => Promise<void>>>;
  let getUser: ReturnType<typeof vi.fn<() => Promise<UserCheck>>>;
  const deps = () => ({ available: true, auth: { getUser }, write, log });
  beforeEach(() => {
    store = { "u-1": ["eat"], "u-2": ["parks"] };
    write = vi.fn(async (id: string, ids: readonly InterestId[]) => {
      if (ids.length === 0) delete store[id];
      else store[id] = [...ids];
    });
    getUser = vi.fn(async () => user());
  });

  it("AT2/AT3: saves the selection", async () => {
    expect(await handleSaveInterests(deps(), ["eat", "coffee", "games"])).toEqual({ kind: "saved", selected: ["eat", "coffee", "games"] });
    expect(store["u-1"]).toEqual(["eat", "coffee", "games"]);
    await handleSaveInterests(deps(), ["eat", "coffee", "parks"]);
    expect(store["u-1"]).toEqual(["eat", "coffee", "parks"]);
  });
  it("AT4: one and six", async () => {
    expect(await handleSaveInterests(deps(), ["parks"])).toEqual({ kind: "saved", selected: ["parks"] });
    expect(store["u-1"]).toEqual(["parks"]);
    const all = [...INTEREST_IDS];
    expect(all).toHaveLength(6);
    expect(await handleSaveInterests(deps(), all)).toEqual({ kind: "saved", selected: all });
    expect(store["u-1"]).toEqual(all);
  });
  it("AT5: clear", async () => {
    expect(await handleSaveInterests(deps(), [])).toEqual({ kind: "cleared" });
    expect(write).toHaveBeenCalledWith("u-1", []);
    expect("u-1" in store).toBe(false);
  });
  it("canonical order", async () => {
    await handleSaveInterests(deps(), ["games", "eat"]);
    expect(write).toHaveBeenCalledWith("u-1", ["eat", "games"]);
  });
  it("AT13: invalid input stores nothing", async () => {
    const inputs: unknown[] = [[...INTEREST_IDS, "eat"], ["eat", "eat"], ["nightclubs"], ["food-drink"], "eat", null, ["x".repeat(5000)]];
    for (const input of inputs) {
      expect(await handleSaveInterests(deps(), input)).toEqual({ kind: "failed" });
    }
    expect(getUser).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    expect(store["u-1"]).toEqual(["eat"]);
  });
  it("AT9/AT10: ended sign-in stores nothing", async () => {
    getUser.mockResolvedValue({ kind: "none" });
    expect(await handleSaveInterests(deps(), ["eat"])).toEqual({ kind: "signed_out" });
    expect(write).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
  it("auth unreachable on save", async () => {
    getUser.mockResolvedValue({ kind: "unreachable" });
    expect(await handleSaveInterests(deps(), ["eat"])).toEqual({ kind: "failed" });
    expect(write).not.toHaveBeenCalled();
    expect(loggedNames()).toEqual(["account_check_failed"]);
    getUser.mockRejectedValue(new Error("x"));
    expect(await handleSaveInterests(deps(), ["eat"])).toEqual({ kind: "failed" });
  });
  it("AT11: user id only from the sign-in", async () => {
    await handleSaveInterests(deps(), ["eat"]);
    expect(write.mock.calls[0][0]).toBe("u-1");
    expect(await handleSaveInterests(deps(), { user_id: "u-2", interest: ["eat"] })).toEqual({ kind: "failed" });
    expect(write).toHaveBeenCalledTimes(1);
    expect(store["u-2"]).toEqual(["parks"]);
    void Y;
  });
  it("AT17: write fails", async () => {
    write.mockRejectedValue(new Error("db down u-1 eat"));
    expect(await handleSaveInterests(deps(), ["coffee"])).toEqual({ kind: "failed" });
    expect(loggedNames()).toEqual(["interests_save_failed"]);
    expect(store["u-1"]).toEqual(["eat"]);
  });
  it("unavailable", async () => {
    expect(await handleSaveInterests({ ...deps(), available: false }, ["eat"])).toEqual({ kind: "signed_out" });
    expect(await handleSaveInterests({ ...deps(), auth: null }, ["eat"])).toEqual({ kind: "signed_out" });
    expect(getUser).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });
  it("fresh objects", async () => {
    const a = await handleSaveInterests(deps(), null);
    const b = await handleSaveInterests(deps(), null);
    expect(a).not.toBe(b);
  });
  it("source stays DI", () => {
    const src = readFileSync("src/lib/flows/interests.ts", "utf8");
    for (const bad of ["server-only", "@/lib/db", "@/lib/auth", "console."]) expect(src).not.toContain(bad);
  });
});
