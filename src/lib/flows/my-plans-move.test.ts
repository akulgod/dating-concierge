import { describe, expect, it, vi } from "vitest";
import type { UserCheck } from "@/lib/core/account";
import { movePath } from "@/lib/core/plan-handoff";
import { handleStartMove } from "./my-plans-move";

const USER: UserCheck = {
  kind: "user",
  user: {
    id: "u1",
    email: "a@example.invalid",
    created_at: "2026-11-01T00:00:00Z",
    user_metadata: {},
    app_metadata: { providers: ["email"] },
  },
};
const ID = "6f1c1c1e-8f0e-4a55-9a3a-0b1f6f3a2b11";
type Begin = Parameters<typeof handleStartMove>[0]["begin"];

function setup(begin: Begin, user: UserCheck = USER) {
  const getUser = vi.fn(async () => user);
  const b = vi.fn(begin);
  const setMoveCookie = vi.fn(async () => {});
  const log = vi.fn();
  const deps = {
    available: true,
    auth: { getUser },
    newCode: () => ({ token: "tok", hash: "hash" }),
    begin: b,
    setMoveCookie,
    log,
  };
  return { deps, begin: b, setMoveCookie, log };
}
const ok: Begin = async () => ({ result: "ok", sessionId: "s1", code: "C0de123456" });

describe("handleStartMove", () => {
  it("the holder opens a live plan here", async () => {
    const t = setup(ok);
    const r = await handleStartMove(t.deps, { op: "open", id: ID });
    expect(t.begin).toHaveBeenCalledWith("u1", ID, "hash");
    expect(t.setMoveCookie).toHaveBeenCalledTimes(1);
    expect(t.setMoveCookie).toHaveBeenCalledWith("s1", "C0de123456", "tok");
    expect(r).toEqual({ kind: "open", href: "/s/C0de123456/open" });
  });

  it("the href carries no code or id", async () => {
    const t = setup(ok);
    const r = await handleStartMove(t.deps, { op: "open", id: ID });
    if (r.kind !== "open") throw new Error("expected open");
    expect(r.href).toBe(movePath("C0de123456"));
    expect(r.href).not.toContain("?");
    expect(r.href).not.toContain(ID);
    expect(r.href).not.toContain("tok");
  });

  it("someone else's plan, an ended plan: nothing", async () => {
    const t = setup(async () => ({ result: "invalid", sessionId: null, code: null }));
    expect(await handleStartMove(t.deps, { op: "open", id: ID })).toEqual({ kind: "failed" });
    expect(t.setMoveCookie).not.toHaveBeenCalled();
    expect(t.log).not.toHaveBeenCalled();
  });

  it("five an hour", async () => {
    const t = setup(async () => ({ result: "limited", sessionId: null, code: null }));
    expect(await handleStartMove(t.deps, { op: "open", id: ID })).toEqual({ kind: "limited" });
    expect(t.setMoveCookie).not.toHaveBeenCalled();
  });

  it("a storage failure", async () => {
    const t = setup(async () => {
      throw new Error("my_plans");
    });
    expect(await handleStartMove(t.deps, { op: "open", id: ID })).toEqual({ kind: "failed" });
    expect(t.log).toHaveBeenCalledTimes(1);
    expect(t.log).toHaveBeenCalledWith("my_plans_move_failed");
    expect(t.setMoveCookie).not.toHaveBeenCalled();
  });

  it("bad input", async () => {
    const t = setup(ok);
    expect(await handleStartMove(t.deps, { op: "remove", id: ID })).toEqual({ kind: "failed" });
    expect(await handleStartMove(t.deps, { op: "open", id: "nope" })).toEqual({ kind: "failed" });
    expect(t.begin).not.toHaveBeenCalled();
  });

  it("signed out", async () => {
    const t = setup(ok, { kind: "none" } as unknown as UserCheck);
    expect(await handleStartMove(t.deps, { op: "open", id: ID })).toEqual({ kind: "signed_out" });
    expect(t.begin).not.toHaveBeenCalled();
  });
});
