import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { GroupKind } from "@/lib/core/group";
import type { View } from "@/lib/core/view";
import { handleStartSave, type StartSaveDeps } from "./plan-save";

const CODE = "abcdefghij12";

function setup(view: View, kind: GroupKind = "pair", callerId: string | null = "p1") {
  const order: string[] = [];
  const deps = {
    loadView: vi.fn(async () => ({ view, kind, callerId })),
    newCode: vi.fn(() => ({ token: "tok-secret", hash: "hash1" })),
    beginSave: vi.fn(async (): Promise<"ok" | "limited"> => {
      order.push("begin");
      return "ok";
    }),
    setSaveCookie: vi.fn(async () => {
      order.push("cookie");
    }),
    log: vi.fn(),
  };
  return { deps: deps satisfies StartSaveDeps, order };
}

describe("handleStartSave", () => {
  it("the share screen creates a code and its cookie", async () => {
    const { deps, order } = setup("share");
    expect(await handleStartSave(deps, CODE)).toEqual({ kind: "ok" });
    expect(deps.beginSave).toHaveBeenCalledTimes(1);
    expect(deps.beginSave).toHaveBeenCalledWith("p1", "hash1");
    expect(deps.setSaveCookie).toHaveBeenCalledTimes(1);
    expect(deps.setSaveCookie).toHaveBeenCalledWith("tok-secret");
    expect(order).toEqual(["begin", "cookie"]);
  });

  it("done, places waiting and results also save", async () => {
    for (const [view, kind] of [["waiting", "pair"], ["waiting_pool", "group"], ["results", "solo"]] as [View, GroupKind][]) {
      const { deps } = setup(view, kind);
      expect(await handleStartSave(deps, CODE)).toEqual({ kind: "ok" });
    }
  });

  it("a visitor with only the link gets nothing", async () => {
    const { deps } = setup("join", "pair", null);
    expect(await handleStartSave(deps, CODE)).toEqual({ kind: "not_allowed" });
    expect(deps.newCode).not.toHaveBeenCalled();
    expect(deps.beginSave).not.toHaveBeenCalled();
    expect(deps.setSaveCookie).not.toHaveBeenCalled();
  });

  it("screens without the button refuse", async () => {
    const cases: [View, GroupKind][] = [
      ["picks", "pair"], ["waiting_picks", "pair"], ["swipe", "pair"], ["full", "pair"],
      ["expired", "pair"], ["not_found", "pair"], ["waiting_pool", "solo"],
    ];
    for (const [view, kind] of cases) {
      const { deps } = setup(view, kind);
      expect(await handleStartSave(deps, CODE)).toEqual({ kind: "not_allowed" });
      expect(deps.beginSave).not.toHaveBeenCalled();
    }
  });

  it("an invalid code refuses before loading", async () => {
    for (const bad of ["../x", 42]) {
      const { deps } = setup("share");
      expect(await handleStartSave(deps, bad)).toEqual({ kind: "not_allowed" });
      expect(deps.loadView).not.toHaveBeenCalled();
    }
  });

  it("over the hourly limit: no cookie", async () => {
    const { deps } = setup("share");
    deps.beginSave.mockResolvedValue("limited");
    expect(await handleStartSave(deps, CODE)).toEqual({ kind: "limited" });
    expect(deps.setSaveCookie).not.toHaveBeenCalled();
  });

  it("a storage failure logs one fixed name", async () => {
    const { deps } = setup("share");
    deps.beginSave.mockRejectedValue(new Error("secret detail"));
    expect(await handleStartSave(deps, CODE)).toEqual({ kind: "failed" });
    expect(deps.log).toHaveBeenCalledTimes(1);
    expect(deps.log).toHaveBeenCalledWith("my_plans_save_failed");
    const all = JSON.stringify([deps.log.mock.calls, deps.beginSave.mock.calls]);
    expect(all).not.toContain("secret detail");
    expect(JSON.stringify(deps.log.mock.calls)).not.toContain("tok-secret");
  });

  it("the cookie is only written after the code is stored", async () => {
    const a = setup("share");
    a.deps.setSaveCookie.mockRejectedValue(new Error("x"));
    expect(await handleStartSave(a.deps, CODE)).toEqual({ kind: "failed" });
    expect(a.deps.log).toHaveBeenCalledWith("my_plans_save_failed");

    const b = setup("share");
    b.deps.beginSave.mockRejectedValue(new Error("x"));
    expect(await handleStartSave(b.deps, CODE)).toEqual({ kind: "failed" });
    expect(b.deps.setSaveCookie).not.toHaveBeenCalled();
  });
});

describe("save start sources", () => {
  it("the cookie writer is httpOnly, uses the constants and has no path literal", () => {
    const src = readFileSync("src/lib/plan-handoff.ts", "utf8");
    expect(src).toContain('import "server-only"');
    expect(src).toContain("httpOnly: true");
    expect(src).toContain("path: SAVE_COOKIE_PATH");
    expect(src).toContain("maxAge: SAVE_COOKIE_MAX_AGE_S");
    expect(src).not.toContain('"/account"');
  });

  it("the action file is a thin use-server module", () => {
    const src = readFileSync("src/app/s/[code]/save-action.ts", "utf8");
    expect(src.startsWith('"use server"')).toBe(true);
    expect([...src.matchAll(/^export\s+(?:async\s+)?(\w+)\s+(\w+)/gm)].map((m) => m[2])).toEqual(["startSave"]);
    expect(src).toContain("loadSessionView(");
    expect(src).not.toContain("redirect(");
    expect(src).not.toContain("cookies(");
  });
});
