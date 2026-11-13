import { describe, expect, it } from "vitest";
import { isLiveMatch } from "./live-match";

const t0 = new Date("2026-11-13T10:00:00.000Z");
const t1 = new Date("2026-11-13T10:00:01.000Z");
const like = (d: Date) => ({ liked: true, createdAt: d });
const pass = (d: Date) => ({ liked: false, createdAt: d });

describe("isLiveMatch", () => {
  it("R1/AT1: other liked first, caller liked second → true", () => {
    expect(isLiveMatch(like(t1), like(t0))).toBe(true);
  });
  it("AT27: caller liked first (re-send after the other's like) → false", () => {
    expect(isLiveMatch(like(t0), like(t1))).toBe(false);
  });
  it("AT21: equal timestamps → false", () => {
    expect(isLiveMatch(like(t0), like(t0))).toBe(false);
  });
  it("AT3: other passed → false", () => {
    expect(isLiveMatch(like(t1), pass(t0))).toBe(false);
  });
  it("AT6: caller saved pass, other liked → false", () => {
    expect(isLiveMatch(pass(t1), like(t0))).toBe(false);
  });
  it("both passed → false", () => {
    expect(isLiveMatch(pass(t1), pass(t0))).toBe(false);
  });
  it("AT4: other hasn't swiped → false", () => {
    expect(isLiveMatch(like(t1), null)).toBe(false);
  });
  it("caller not saved → false", () => {
    expect(isLiveMatch(null, like(t0))).toBe(false);
  });
  it("nothing saved → false", () => {
    expect(isLiveMatch(null, null)).toBe(false);
  });
  it("sub-ms order is not reversed", () => {
    expect(isLiveMatch(like(new Date(t0.getTime() + 1)), like(t0))).toBe(true);
  });
});
