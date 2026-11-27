import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { GroupKind } from "./group";
import {
  SAVE_CODE_TTL_S, SAVE_COOKIE_MAX_AGE_S, SAVE_COOKIE_PATH, SAVE_HANDOFF_PATH,
  canSave, moveCookieName, movePath, ownSeatPath, planStatus,
} from "./plan-handoff";
import type { View } from "./view";

const KINDS: GroupKind[] = ["solo", "pair", "group"];

describe("plan handoff", () => {
  it("save shows on share, done, places waiting and results", () => {
    for (const k of KINDS) for (const v of ["share", "waiting", "results"] as View[]) expect(canSave(v, k)).toBe(true);
    expect(canSave("waiting_pool", "pair")).toBe(true);
    expect(canSave("waiting_pool", "group")).toBe(true);
    expect(canSave("waiting_pool", "solo")).toBe(false);
  });

  it("save never shows elsewhere", () => {
    const views: View[] = ["join", "full", "expired", "not_found", "picks", "waiting_picks", "swipe"];
    for (const k of KINDS) for (const v of views) expect(canSave(v, k)).toBe(false);
  });

  it("moved is neither saveable nor a status", () => {
    for (const k of KINDS) expect(canSave("moved", k)).toBe(false);
    expect(planStatus("moved")).toBeNull();
  });

  it("status follows the seat's view", () => {
    for (const v of ["share", "picks", "waiting_picks", "swipe"] as View[]) expect(planStatus(v)).toBe("your_turn");
    for (const v of ["waiting", "waiting_pool"] as View[]) expect(planStatus(v)).toBe("waiting");
    expect(planStatus("results")).toBe("results");
    for (const v of ["join", "full", "expired", "not_found"] as View[]) expect(planStatus(v)).toBeNull();
  });

  it("paths and cookie names", () => {
    expect(movePath("AbCdEf1234")).toBe("/s/AbCdEf1234/open");
    expect(ownSeatPath("AbCdEf1234")).toBe("/s/AbCdEf1234?seat=own");
    expect(moveCookieName("x")).toBe("mv_x");
    expect(SAVE_COOKIE_MAX_AGE_S).toBeGreaterThan(SAVE_CODE_TTL_S);
    expect(SAVE_HANDOFF_PATH.startsWith(SAVE_COOKIE_PATH + "/")).toBe(true);
  });

  it("client-safe", () => {
    const src = readFileSync(new URL("./plan-handoff.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/node:/);
    expect(src).not.toMatch(/server-only/);
    expect(src).not.toMatch(/from\s+["'][^"']*(account|my-plans|@\/lib\/auth)/);
  });
});
