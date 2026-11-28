import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { LogEvent } from "@/lib/core/log-event";
import { handleRedeemMove, type RedeemMoveDeps } from "./seat-move";

const CODE = "C0de123456";
const NOW = new Date("2026-11-20T12:00:00.000Z");
const EXPIRES = new Date("2026-11-20T12:00:10.500Z");
const SESSION = { id: "s1", code: CODE, expiresAt: EXPIRES };
const MOVE_TOKEN = "m".repeat(43);
const FRESH = { token: "f".repeat(43), hash: "a".repeat(64) };

type World = {
  session?: typeof SESSION | null;
  moveToken?: string | null;
  callerHash?: string | null;
  redeem?: "moved" | "same" | "own_seat" | "invalid" | "throw";
  clearThrows?: boolean;
  setThrows?: boolean;
  now?: Date;
};

function make(w: World = {}) {
  const calls: string[] = [];
  const args: Record<string, unknown[][]> = {};
  const rec = (name: string, a: unknown[]) => {
    calls.push(name);
    (args[name] ??= []).push(a);
  };
  const logs: LogEvent[] = [];
  // Like Next's mutable cookies in a Route Handler: once cleared, the move cookie reads as gone.
  let cleared = false;
  const deps: RedeemMoveDeps = {
    async getSession(...a) {
      rec("getSession", a);
      return w.session === undefined ? SESSION : w.session;
    },
    async moveToken(...a) {
      rec("moveToken", a);
      if (cleared) return null;
      return w.moveToken === undefined ? MOVE_TOKEN : w.moveToken;
    },
    async callerHash(...a) {
      rec("callerHash", a);
      return w.callerHash === undefined ? "c".repeat(64) : w.callerHash;
    },
    async clearMoveCookie(...a) {
      rec("clearMoveCookie", a);
      if (w.clearThrows) throw new Error("boom");
      cleared = true;
    },
    newToken(...a) {
      rec("newToken", a);
      return FRESH;
    },
    hash(token) {
      rec("hash", [token]);
      return `h(${token})`;
    },
    async redeem(...a) {
      rec("redeem", a);
      if (w.redeem === "throw") throw new Error("db down");
      return w.redeem ?? "moved";
    },
    async setParticipant(...a) {
      rec("setParticipant", a);
      if (w.setThrows) throw new Error("cookie");
    },
    now() {
      return w.now ?? NOW;
    },
    log(e, ...rest) {
      rec("log", [e, ...rest]);
      logs.push(e);
    },
  };
  return { deps, calls, args, logs };
}

describe("handleRedeemMove", () => {
  it("a valid code moves the seat here", async () => {
    const { deps, calls, args } = make();
    expect(await handleRedeemMove(deps, CODE)).toEqual({ to: "/s/C0de123456" });
    expect(calls.indexOf("moveToken")).toBe(calls.indexOf("getSession") + 1);
    expect(calls.indexOf("clearMoveCookie")).toBeGreaterThan(calls.indexOf("callerHash"));
    expect(calls.indexOf("clearMoveCookie")).toBeLessThan(calls.indexOf("redeem"));
    expect(calls.filter((c) => c === "setParticipant")).toHaveLength(1);
    expect(calls.indexOf("setParticipant")).toBeGreaterThan(calls.indexOf("redeem"));
    expect(args.setParticipant[0]).toEqual([SESSION, FRESH.token, 11]);
  });

  it("the move code is read before its cookie is cleared", async () => {
    const { deps, calls, args } = make();
    expect(await handleRedeemMove(deps, CODE)).toEqual({ to: "/s/C0de123456" });
    expect(calls).toContain("redeem");
    expect(args.redeem[0][1]).toBe(`h(${MOVE_TOKEN})`);
  });

  it("the cookie is written only after the database moved the seat", async () => {
    const { deps, calls, logs } = make({ redeem: "throw" });
    expect(await handleRedeemMove(deps, CODE)).toEqual({ to: "/s/C0de123456" });
    expect(calls).not.toContain("setParticipant");
    expect(logs).toEqual(["my_plans_move_failed"]);
  });

  it("a failed cookie write after the move is logged and lands on the session link", async () => {
    const { deps, calls, logs } = make({ setThrows: true });
    expect(await handleRedeemMove(deps, CODE)).toEqual({ to: "/s/C0de123456" });
    expect(calls).toContain("setParticipant");
    expect(logs).toEqual(["my_plans_move_failed"]);
  });

  it("this browser already holds that seat", async () => {
    const { deps, calls } = make({ redeem: "same" });
    expect(await handleRedeemMove(deps, CODE)).toEqual({ to: "/s/C0de123456" });
    expect(calls).not.toContain("setParticipant");
  });

  it("this browser has its own seat", async () => {
    const { deps, calls } = make({ redeem: "own_seat" });
    expect(await handleRedeemMove(deps, CODE)).toEqual({ to: "/s/C0de123456?seat=own" });
    expect(calls).not.toContain("setParticipant");
  });

  it("expired, used or forged codes move nothing", async () => {
    const { deps, calls, logs } = make({ redeem: "invalid" });
    expect(await handleRedeemMove(deps, CODE)).toEqual({ to: "/s/C0de123456" });
    expect(calls).not.toContain("setParticipant");
    expect(logs).toEqual([]);
  });

  it("no move cookie: nothing moves and nothing is asked", async () => {
    const { deps, calls } = make({ moveToken: null });
    expect(await handleRedeemMove(deps, CODE)).toEqual({ to: "/s/C0de123456" });
    expect(calls).toContain("clearMoveCookie");
    expect(calls).not.toContain("redeem");
    expect(calls).not.toContain("setParticipant");
  });

  it("an ended session moves nothing", async () => {
    for (const now of [EXPIRES, new Date(EXPIRES.getTime() + 1000)]) {
      const { deps, calls } = make({ now });
      expect(await handleRedeemMove(deps, CODE)).toEqual({ to: "/s/C0de123456" });
      expect(calls).toContain("clearMoveCookie");
      expect(calls).not.toContain("redeem");
      expect(calls).not.toContain("setParticipant");
    }
  });

  it("unknown link", async () => {
    const unknown = make({ session: null });
    expect(await handleRedeemMove(unknown.deps, CODE)).toEqual({ to: "/s/C0de123456" });
    expect(unknown.calls).toEqual(["getSession"]);

    for (const bad of ["../x", "", "short", 42, null, undefined]) {
      const invalid = make();
      expect(await handleRedeemMove(invalid.deps, bad)).toEqual({ to: "/" });
      expect(invalid.calls).toEqual([]);
    }
  });

  it("the move hash, never the token, reaches the database", async () => {
    const { deps, args } = make({ callerHash: "c".repeat(64) });
    await handleRedeemMove(deps, CODE);
    expect(args.redeem[0]).toEqual(["s1", `h(${MOVE_TOKEN})`, "c".repeat(64), FRESH.hash]);
    expect(JSON.stringify(args.redeem)).not.toContain(`"${MOVE_TOKEN}"`);
    expect(JSON.stringify(args.redeem)).not.toContain(FRESH.token);

    const noCaller = make({ callerHash: null });
    await handleRedeemMove(noCaller.deps, CODE);
    expect(noCaller.args.redeem[0][2]).toBeNull();

    const failed = make({ redeem: "throw" });
    await handleRedeemMove(failed.deps, CODE);
    expect(failed.args.log).toEqual([["my_plans_move_failed"]]);
  });

  it("a failed clear doesn't stop the move", async () => {
    const { deps, calls } = make({ clearThrows: true });
    expect(await handleRedeemMove(deps, CODE)).toEqual({ to: "/s/C0de123456" });
    expect(calls).toContain("redeem");
    expect(calls).toContain("setParticipant");
  });

  it("a session ending in under a second still gets a cookie that lasts a second", async () => {
    const { deps, args } = make({ now: new Date(EXPIRES.getTime() - 1) });
    await handleRedeemMove(deps, CODE);
    expect(args.setParticipant[0][2]).toBe(1);
  });
});

describe("move route sources", () => {
  it("the open route redirects with 303, no-store and no referrer, and reads no query", () => {
    const src = readFileSync("src/app/s/[code]/open/route.ts", "utf8");
    expect([...src.matchAll(/export\s+(?:async\s+)?(?:function|const|let|var|class|type|\{)\s*(\w*)/g)].map((m) => m[1])).toEqual(["GET"]);
    expect(src).toContain("status: 303");
    expect(src).toContain('"private, no-store"');
    expect(src).toContain('"no-referrer"');
    expect(src).not.toContain("searchParams");
    expect(src).not.toContain("@/lib/auth");
    expect(src.toLowerCase()).not.toContain("account");
  });

  it("the move cookie is cleared on the session path and read only when well formed", () => {
    const src = readFileSync("src/lib/participant.ts", "utf8");
    const clear = src.slice(src.indexOf("export async function clearMoveCookie"));
    expect(clear).toContain("path: `/s/${session.code}`");
    expect(clear).toContain("maxAge: 0");
    const read = src.slice(src.indexOf("export async function readMoveToken"), src.indexOf("export async function clearMoveCookie"));
    expect(read).toContain("isWellFormedToken");
  });
});
