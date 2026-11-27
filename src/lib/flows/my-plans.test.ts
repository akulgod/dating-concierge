import { describe, expect, it, vi } from "vitest";
import type { UserCheck } from "@/lib/core/account";
import { toPlanRow, type SavedPlanRecord } from "@/lib/core/my-plans";
import type { SeatStatus } from "@/lib/core/plan-handoff";
import { handleRemovePlan, handleSaveRedeem, loadMyPlans } from "./my-plans";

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

const rec = (id: string, participantId: string | null, matchIds: string[] | null = null): SavedPlanRecord => ({
  id,
  participantId,
  savedAt: new Date("2026-11-20T10:00:00Z"),
  setup: null,
  groupSize: 2,
  matchSource: null,
  matchIds,
  matchKinds: null,
});
const seatStatus: SeatStatus = { code: "abc", areaText: "Soho", status: "waiting", joined: 1, groupSize: 2 };

function loadDeps(over: Partial<Parameters<typeof loadMyPlans>[0]> = {}) {
  const getUser = vi.fn(async () => USER);
  const list = vi.fn(async (): Promise<SavedPlanRecord[]> => []);
  const seat = vi.fn(async (): Promise<SeatStatus | null> => null);
  const recordMatches = vi.fn();
  const log = vi.fn();
  return {
    getUser,
    list,
    seat,
    recordMatches,
    log,
    deps: {
      available: true,
      auth: { getUser },
      proxyCheck: "ok",
      notice: null,
      pendingSave: false,
      list,
      seat,
      recordMatches,
      log,
      ...over,
    } as Parameters<typeof loadMyPlans>[0],
  };
}

describe("loadMyPlans", () => {
  it("signed out: no plan data", async () => {
    const t = loadDeps();
    t.getUser.mockResolvedValue({ kind: "none" } as UserCheck);
    expect(await loadMyPlans(t.deps)).toEqual({ kind: "signed_out", pendingSave: false, googleFailed: false });
    expect(t.list).not.toHaveBeenCalled();
    const u = loadDeps({ pendingSave: true, notice: "google_failed" });
    u.getUser.mockResolvedValue({ kind: "none" } as UserCheck);
    expect(await loadMyPlans(u.deps)).toEqual({ kind: "signed_out", pendingSave: true, googleFailed: true });
  });

  it("no proxy check: couldn't check", async () => {
    const t = loadDeps({ proxyCheck: null });
    expect(await loadMyPlans(t.deps)).toEqual({ kind: "unreachable" });
    expect(t.getUser).not.toHaveBeenCalled();
    expect(t.log).toHaveBeenCalledWith("account_check_failed");
  });

  it("lists only this holder's plans", async () => {
    const t = loadDeps();
    const a = rec("a", "p1");
    const b = rec("b", null, ["x"]);
    t.list.mockResolvedValue([a, b]);
    t.seat.mockResolvedValue(seatStatus);
    const v = await loadMyPlans(t.deps);
    expect(t.list).toHaveBeenCalledTimes(1);
    expect(t.list).toHaveBeenCalledWith("u1");
    expect(t.seat.mock.calls).toEqual([["p1"]]);
    expect(v).toEqual({ kind: "signed_in", rows: [toPlanRow(a, seatStatus), toPlanRow(b, null)], notice: null });
  });

  it("a seat whose session has ended is a past row", async () => {
    const t = loadDeps();
    t.list.mockResolvedValue([rec("a", "p1", ["x"])]);
    const v = await loadMyPlans(t.deps);
    if (v.kind !== "signed_in") throw new Error("expected signed_in");
    expect(v.rows[0].live).toBeNull();
    expect(v.rows[0].ended).toBe("matches");
  });

  it("a live seat with results and no recorded matches records them again", async () => {
    const t = loadDeps();
    t.list.mockResolvedValue([rec("a", "p1"), rec("b", "p2", ["x"]), rec("c", "p3"), rec("d", null)]);
    t.seat.mockImplementation(async (...a: unknown[]) => (a[0] === "p3" ? seatStatus : { ...seatStatus, status: "results" as const }));
    const v = await loadMyPlans(t.deps);
    expect(v.kind).toBe("signed_in");
    expect(t.recordMatches.mock.calls).toEqual([["p1"]]);
  });

  it("load failures show the couldn't-load view", async () => {
    const t = loadDeps();
    t.list.mockRejectedValue(new Error("my_plans"));
    expect(await loadMyPlans(t.deps)).toEqual({ kind: "load_failed" });
    expect(t.log).toHaveBeenCalledTimes(1);
    expect(t.log).toHaveBeenCalledWith("my_plans_load_failed");
  });

  it("one seat that fails to load shows its snapshot row; the others still load", async () => {
    const t = loadDeps();
    t.list.mockResolvedValue([rec("a", "p1"), rec("b", "p2", ["x"]), rec("c", "p3")]);
    t.seat.mockImplementation(async (...a: unknown[]) => {
      if (a[0] === "p2") throw new Error("x");
      return seatStatus;
    });
    const v = await loadMyPlans(t.deps);
    if (v.kind !== "signed_in") throw new Error("expected signed_in");
    expect(v.rows.map((r) => [r.id, r.live?.status ?? null, r.ended])).toEqual([
      ["a", "waiting", null],
      ["b", null, "matches"],
      ["c", "waiting", null],
    ]);
    expect(t.log.mock.calls).toEqual([["my_plans_load_failed"]]);
  });

  it("seats load in parallel, each once", async () => {
    const t = loadDeps();
    t.list.mockResolvedValue([rec("a", "p1"), rec("b", "p2"), rec("c", "p1")]);
    let inFlight = 0;
    let most = 0;
    t.seat.mockImplementation(async () => {
      inFlight++;
      most = Math.max(most, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      return seatStatus;
    });
    await loadMyPlans(t.deps);
    expect(most).toBe(2);
    expect(t.seat.mock.calls).toEqual([["p1"], ["p2"]]);
  });

  it("the notice reaches the list", async () => {
    expect(await loadMyPlans(loadDeps({ notice: "plan_saved" }).deps)).toMatchObject({ notice: "plan_saved" });
    expect(await loadMyPlans(loadDeps({ notice: "google_failed" }).deps)).toMatchObject({ notice: null });
  });
});

describe("handleRemovePlan", () => {
  function setup(user: UserCheck = USER) {
    const remove = vi.fn(async () => ({ removed: true, live: true }));
    return { remove, deps: { available: true, auth: { getUser: async () => user }, remove } };
  }
  it("only own plans", async () => {
    const t = setup();
    expect(await handleRemovePlan(t.deps, { op: "remove", id: ID })).toEqual({ kind: "removed", live: true });
    expect(t.remove).toHaveBeenCalledWith("u1", ID);
    t.remove.mockResolvedValue({ removed: false, live: false });
    expect(await handleRemovePlan(t.deps, { op: "remove", id: ID })).toEqual({ kind: "failed" });
    t.remove.mockClear();
    expect(await handleRemovePlan(t.deps, { op: "remove", id: "nope" })).toEqual({ kind: "failed" });
    expect(await handleRemovePlan(t.deps, { op: "open", id: ID })).toEqual({ kind: "failed" });
    expect(t.remove).not.toHaveBeenCalled();
    const s = setup({ kind: "none" } as UserCheck);
    expect(await handleRemovePlan(s.deps, { op: "remove", id: ID })).toEqual({ kind: "signed_out" });
    expect(s.remove).not.toHaveBeenCalled();
  });
  it("unreachable or a storage error fails", async () => {
    expect(await handleRemovePlan(setup({ kind: "unreachable" } as UserCheck).deps, { op: "remove", id: ID })).toEqual({ kind: "failed" });
    const t = setup();
    t.remove.mockRejectedValue(new Error("x"));
    expect(await handleRemovePlan(t.deps, { op: "remove", id: ID })).toEqual({ kind: "failed" });
  });
});

describe("handleSaveRedeem", () => {
  function setup(over: { token?: string | null; user?: UserCheck } = {}) {
    const getUser = vi.fn(async () => over.user ?? USER);
    const redeem = vi.fn(async (): Promise<{ result: "saved" | "already" | "invalid"; sessionId: string | null }> => ({
      result: "saved",
      sessionId: "s1",
    }));
    const recordMatches = vi.fn(async () => {});
    const log = vi.fn();
    return {
      getUser,
      redeem,
      recordMatches,
      log,
      deps: {
        available: true,
        auth: { getUser },
        token: over.token === undefined ? "t" : over.token,
        hash: (t: string) => (t === "t" ? "h" : "?"),
        redeem,
        recordMatches,
        log,
      },
    };
  }
  it("save redeemed signed in", async () => {
    const t = setup();
    expect(await handleSaveRedeem(t.deps)).toEqual({ kind: "done", notice: "plan_saved" });
    expect(t.redeem).toHaveBeenCalledWith("h", "u1");
    expect(t.recordMatches).toHaveBeenCalledTimes(1);
    expect(t.recordMatches).toHaveBeenCalledWith("s1");
  });
  it("already saved here", async () => {
    const t = setup();
    t.redeem.mockResolvedValue({ result: "already", sessionId: "s1" });
    expect(await handleSaveRedeem(t.deps)).toEqual({ kind: "done", notice: "plan_already" });
    expect(t.recordMatches.mock.calls).toEqual([["s1"]]);
  });
  it("taken, expired or replayed: one generic failure", async () => {
    const t = setup();
    t.redeem.mockResolvedValue({ result: "invalid", sessionId: null });
    expect(await handleSaveRedeem(t.deps)).toEqual({ kind: "done", notice: "plan_save_failed" });
    expect(t.recordMatches).not.toHaveBeenCalled();
    expect(t.log).not.toHaveBeenCalled();
  });
  it("a storage failure on save", async () => {
    const t = setup();
    t.redeem.mockRejectedValue(new Error("x"));
    expect(await handleSaveRedeem(t.deps)).toEqual({ kind: "done", notice: "plan_save_failed" });
    expect(t.log).toHaveBeenCalledTimes(1);
    expect(t.log).toHaveBeenCalledWith("my_plans_save_failed");
  });
  it("no code: nothing happens", async () => {
    const t = setup({ token: null });
    expect(await handleSaveRedeem(t.deps)).toEqual({ kind: "no_code" });
    expect(t.getUser).not.toHaveBeenCalled();
  });
  it("signed out with a code keeps it for after sign-in", async () => {
    const t = setup({ user: { kind: "none" } as UserCheck });
    expect(await handleSaveRedeem(t.deps)).toEqual({ kind: "signed_out" });
    expect(t.redeem).not.toHaveBeenCalled();
  });
  it("unreachable", async () => {
    const t = setup({ user: { kind: "unreachable" } as UserCheck });
    expect(await handleSaveRedeem(t.deps)).toEqual({ kind: "unreachable" });
  });
});
