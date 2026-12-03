import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UserCheck } from "@/lib/core/account";
import type { LogEvent } from "@/lib/core/log-event";
import { handleDeleteProfile, handleSaveProfile, loadProfiles } from "./profiles";

const U = {
  id: "u-1",
  email: "ada@example.invalid",
  created_at: "2026-11-22T10:00:00Z",
  user_metadata: { full_name: "Ada" },
  app_metadata: { providers: ["email"] },
};
const ID = "6f1c1f0e-5f0a-4c1e-9a53-0d6a3f1d2b7a";
const OTHER = "0b9a8f6e-1d2c-4b3a-8e7f-123456789abc";

let log: ReturnType<typeof vi.fn<(e: LogEvent) => void>>;
let spies: ReturnType<typeof vi.spyOn>[];
beforeEach(() => {
  log = vi.fn<(e: LogEvent) => void>();
  spies = (["warn", "error", "log"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
});
afterEach(() => {
  for (const s of spies) expect(s).not.toHaveBeenCalled();
  const text = JSON.stringify(log.mock.calls);
  for (const bad of ["u-1", "ada@", "Sam", "sam", "boom", "Error"]) expect(text).not.toContain(bad);
  vi.restoreAllMocks();
});

const user = (): UserCheck => ({ kind: "user", user: U });
const signedIn = () => ({ getUser: vi.fn(async () => user()) });
const loggedNames = () => log.mock.calls.map((c) => c[0]);

describe("loadProfiles", () => {
  const base = () => ({ available: true, proxyCheck: "ok" as string | null, googleFailed: false, log });

  it("unavailable calls nothing", async () => {
    const getUser = vi.fn();
    const list = vi.fn();
    expect(await loadProfiles({ ...base(), available: false, auth: { getUser }, list })).toEqual({ kind: "unavailable" });
    expect(await loadProfiles({ ...base(), auth: null, list })).toEqual({ kind: "unavailable" });
    expect(getUser).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
  it("proxy unreachable never calls getUser", async () => {
    for (const proxyCheck of ["unreachable", null]) {
      log.mockClear();
      const getUser = vi.fn();
      const list = vi.fn();
      expect(await loadProfiles({ ...base(), proxyCheck, auth: { getUser }, list })).toEqual({ kind: "unreachable" });
      expect(getUser).not.toHaveBeenCalled();
      expect(list).not.toHaveBeenCalled();
      expect(loggedNames()).toEqual(["account_check_failed"]);
    }
  });
  it("getUser unreachable", async () => {
    for (const getUser of [
      async (): Promise<UserCheck> => ({ kind: "unreachable" }),
      async (): Promise<UserCheck> => {
        throw new Error("x");
      },
    ]) {
      log.mockClear();
      const list = vi.fn();
      expect(await loadProfiles({ ...base(), auth: { getUser }, list })).toEqual({ kind: "unreachable" });
      expect(list).not.toHaveBeenCalled();
      expect(loggedNames()).toEqual(["account_check_failed"]);
    }
  });
  it("signed out shows nothing", async () => {
    const list = vi.fn();
    const auth = { getUser: async (): Promise<UserCheck> => ({ kind: "none" }) };
    expect(await loadProfiles({ ...base(), auth, list })).toEqual({ kind: "signed_out", googleFailed: false });
    expect(await loadProfiles({ ...base(), googleFailed: true, auth, list })).toEqual({
      kind: "signed_out",
      googleFailed: true,
    });
    expect(list).not.toHaveBeenCalled();
  });
  it("an account with no profiles lists none", async () => {
    const list = vi.fn(async () => []);
    expect(await loadProfiles({ ...base(), auth: signedIn(), list })).toEqual({ kind: "signed_in", profiles: [], asks: [] });
  });
  it("sorted rows, own user only", async () => {
    const row = (id: string, name: string) => ({ id, kind: "friend", name, interests: ["eat"] });
    const list = vi.fn(async () => [row("3", "zoe"), row("1", "Alex"), row("2", "mia")]);
    const r = await loadProfiles({ ...base(), auth: signedIn(), list });
    expect(r.kind === "signed_in" && r.profiles.map((p) => p.name)).toEqual(["Alex", "mia", "zoe"]);
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith("u-1");
  });
  it("drops malformed rows", async () => {
    const list = async () => [
      { id: "1", kind: "x", name: "Bad", interests: ["eat"] },
      { id: "2", kind: "group", name: "Ok", interests: ["eat"] },
    ];
    const r = await loadProfiles({ ...base(), auth: signedIn(), list });
    expect(r.kind === "signed_in" && r.profiles.map((p) => p.name)).toEqual(["Ok"]);
  });
  it("AT4 waiting asks come apart from profiles", async () => {
    const list = async () => [
      { id: ID, kind: "friend", name: "Sam", interests: null, source: "link", link_valid: true },
      { id: OTHER, kind: "friend", name: "Alex", interests: ["eat"], source: "link", link_valid: false },
      { id: "h", kind: "group", name: "Crew", interests: ["parks"], source: "holder", link_valid: false },
    ];
    expect(await loadProfiles({ ...base(), auth: signedIn(), list })).toStrictEqual({
      kind: "signed_in",
      profiles: [
        { id: OTHER, kind: "friend", name: "Alex", interests: ["eat"], link: { valid: false } },
        { id: "h", kind: "group", name: "Crew", interests: ["parks"] },
      ],
      asks: [{ id: ID, name: "Sam", linkValid: true }],
    });
  });
  it("AT8 nothing time-like reaches the view", async () => {
    const times = { created_at: "2026-12-01T10:00:00Z", updated_at: "2026-12-01T10:00:00Z", expires_at: "2026-12-08T10:00:00Z" };
    const list = async () => [
      { id: ID, kind: "friend", name: "Sam", interests: null, source: "link", link_valid: true, ...times },
      { id: OTHER, kind: "friend", name: "Alex", interests: ["eat"], source: "link", link_valid: true, ...times },
      { id: "h", kind: "group", name: "Crew", interests: ["parks"], source: "holder", link_valid: false, ...times },
    ];
    const text = JSON.stringify(await loadProfiles({ ...base(), auth: signedIn(), list }));
    for (const bad of ["created_at", "updated_at", "expires_at", '"2026']) expect(text).not.toContain(bad);
  });
  it("asks sorted by name", async () => {
    const ask = (id: string, name: string) => ({ id, kind: "friend", name, interests: null, source: "link", link_valid: true });
    const list = async () => [ask("1", "zed"), ask("2", "Bea")];
    const r = await loadProfiles({ ...base(), auth: signedIn(), list });
    expect(r.kind === "signed_in" && r.asks.map((a) => a.name)).toEqual(["Bea", "zed"]);
  });
  it("read fails", async () => {
    const list = async () => {
      throw new Error("boom Sam");
    };
    expect(await loadProfiles({ ...base(), auth: signedIn(), list })).toEqual({ kind: "load_failed" });
    expect(loggedNames()).toEqual(["profiles_load_failed"]);
  });
});

describe("handleSaveProfile", () => {
  const mk = () => ({
    available: true,
    auth: signedIn(),
    create: vi.fn(async (): Promise<"created" | "limit" | "duplicate"> => "created"),
    update: vi.fn(async (): Promise<"updated" | "not_found" | "duplicate"> => "updated"),
    log,
  });

  it("saves a create", async () => {
    const d = mk();
    const r = await handleSaveProfile(d, { id: "", kind: "friend", name: "Sam", interests: ["eat", "games"] });
    expect(r).toEqual({ kind: "saved" });
    expect(d.create).toHaveBeenCalledWith("u-1", { kind: "friend", name: "Sam", key: "sam", interests: ["eat", "games"] });
    expect(d.update).not.toHaveBeenCalled();
  });
  it("saves an update", async () => {
    const d = mk();
    const r = await handleSaveProfile(d, { id: ID, kind: "friend", name: "Sammy", interests: ["eat", "coffee"] });
    expect(r).toEqual({ kind: "saved" });
    expect(d.update).toHaveBeenCalledWith("u-1", ID, { name: "Sammy", key: "sammy", interests: ["eat", "coffee"] });
    expect(d.create).not.toHaveBeenCalled();
  });
  it("duplicate", async () => {
    const d = { ...mk(), create: vi.fn(async (): Promise<"created" | "limit" | "duplicate"> => "duplicate") };
    expect(await handleSaveProfile(d, { id: "", kind: "group", name: "Sam", interests: ["eat"] })).toEqual({
      kind: "name_taken",
    });
  });
  it("limit", async () => {
    const d = { ...mk(), create: vi.fn(async (): Promise<"created" | "limit" | "duplicate"> => "limit") };
    expect(await handleSaveProfile(d, { id: "", kind: "friend", name: "Sam", interests: ["eat"] })).toEqual({
      kind: "limit",
    });
  });
  it("invalid name touches nothing", async () => {
    const d = mk();
    expect(await handleSaveProfile(d, { id: "", kind: "friend", name: "sam@x.io", interests: ["eat"] })).toEqual({
      kind: "name_invalid",
    });
    expect(d.create).not.toHaveBeenCalled();
    expect(d.update).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
  it("a signed-out caller gets signed_out even with an invalid name", async () => {
    const d = { ...mk(), auth: { getUser: vi.fn(async (): Promise<UserCheck> => ({ kind: "none" })) } };
    expect(await handleSaveProfile(d, { id: "", kind: "friend", name: "sam@x.io", interests: [] })).toEqual({
      kind: "signed_out",
    });
    expect(d.create).not.toHaveBeenCalled();
  });
  it("refuses a save with missing interests", async () => {
    const d = mk();
    expect(await handleSaveProfile(d, { id: "", kind: "friend", name: "Sam", interests: [] })).toEqual({
      kind: "interests_missing",
    });
    expect(await handleSaveProfile(d, { id: "", kind: "friend", name: "Sam", interests: ["bowling"] })).toEqual({
      kind: "failed",
    });
    expect(d.create).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
  it("another account's profile id is treated like a random id", async () => {
    const d = { ...mk(), update: vi.fn(async (...args: unknown[]): Promise<"updated" | "not_found" | "duplicate"> => (void args, "not_found")) };
    const a = await handleSaveProfile(d, { id: OTHER, kind: "friend", name: "Sam", interests: ["eat"] });
    const b = await handleSaveProfile(d, { id: ID, kind: "friend", name: "Sam", interests: ["eat"] });
    expect(a).toEqual({ kind: "not_found" });
    expect(b).toEqual(a);
    expect(log).not.toHaveBeenCalled();
  });
  it("save failure logs only the fixed name", async () => {
    const d = {
      ...mk(),
      create: vi.fn(async (): Promise<"created" | "limit" | "duplicate"> => {
        throw new Error("duplicate key (…)=(…, sam)");
      }),
    };
    expect(await handleSaveProfile(d, { id: "", kind: "friend", name: "Sam", interests: ["eat"] })).toEqual({
      kind: "failed",
    });
    expect(loggedNames()).toEqual(["profiles_save_failed"]);
  });
  it("signed out", async () => {
    const d = { ...mk(), auth: { getUser: vi.fn(async (): Promise<UserCheck> => ({ kind: "none" })) } };
    const input = { id: "", kind: "friend", name: "Sam", interests: ["eat"] };
    expect(await handleSaveProfile(d, input)).toEqual({ kind: "signed_out" });
    expect(await handleSaveProfile({ ...mk(), available: false }, input)).toEqual({ kind: "signed_out" });
    expect(d.create).not.toHaveBeenCalled();
  });
  it("user id only from the sign-in", async () => {
    const d = mk();
    const input = { id: "", kind: "friend", name: "Sam", interests: ["eat"], user_id: "evil" };
    await handleSaveProfile(d, input);
    expect(d.create.mock.calls[0]).toEqual(["u-1", expect.anything()]);
  });
});

describe("handleDeleteProfile", () => {
  const mk = (out: boolean | Error = true) => ({
    available: true,
    auth: signedIn(),
    remove: vi.fn(async (...args: unknown[]) => {
      void args;
      if (out instanceof Error) throw out;
      return out;
    }),
    log,
  });

  it("deletes", async () => {
    const d = mk(true);
    expect(await handleDeleteProfile(d, { id: ID })).toEqual({ kind: "deleted" });
    expect(d.remove).toHaveBeenCalledWith("u-1", ID);
  });
  it("delete of another's or a random id", async () => {
    const d = mk(false);
    const a = await handleDeleteProfile(d, { id: OTHER });
    const b = await handleDeleteProfile(d, { id: ID });
    expect(a).toEqual({ kind: "not_found" });
    expect(b).toEqual(a);
    d.remove.mockClear();
    expect(await handleDeleteProfile(d, { id: "x" })).toEqual({ kind: "not_found" });
    expect(d.remove).not.toHaveBeenCalled();
  });
  it("delete failure", async () => {
    const d = mk(new Error("boom Sam"));
    expect(await handleDeleteProfile(d, { id: ID })).toEqual({ kind: "failed" });
    expect(loggedNames()).toEqual(["profiles_delete_failed"]);
  });
  it("signed out", async () => {
    const d = { ...mk(), auth: { getUser: vi.fn(async (): Promise<UserCheck> => ({ kind: "none" })) } };
    expect(await handleDeleteProfile(d, { id: ID })).toEqual({ kind: "signed_out" });
    expect(await handleDeleteProfile({ ...mk(), available: false }, { id: ID })).toEqual({ kind: "signed_out" });
    expect(d.remove).not.toHaveBeenCalled();
  });
});
