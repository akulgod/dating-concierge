import { describe, expect, it } from "vitest";
import { isPoolStuck, visibleArea } from "./pool-state";

const t0 = new Date("2026-01-01T00:00:00Z");
const at = (s: number) => new Date(t0.getTime() + s * 1000);

describe("isPoolStuck", () => {
  it("AT29: 21 s after the second submission → stuck", () => {
    expect(isPoolStuck([t0, at(10)], at(31))).toBe(true);
  });
  it("19 s → not stuck", () => {
    expect(isPoolStuck([t0, at(10)], at(29))).toBe(false);
  });
  it("exactly 20 s → stuck", () => {
    expect(isPoolStuck([t0, at(10)], at(30))).toBe(true);
  });
  it("uses the later date whichever order they come in", () => {
    expect(isPoolStuck([at(10), t0], at(29))).toBe(false);
    expect(isPoolStuck([at(10), t0], at(30))).toBe(true);
  });
  it("one submission only → never stuck", () => {
    expect(isPoolStuck([t0], at(3600))).toBe(false);
    expect(isPoolStuck([], at(3600))).toBe(false);
  });
});

describe("visibleArea", () => {
  it("shows while pending or built", () => {
    expect(visibleArea("Pune", "pending")).toBe("Pune");
    expect(visibleArea("Pune", "built")).toBe("Pune");
  });
  it("hides after fallback or without an area", () => {
    expect(visibleArea("Pune", "fallback")).toBeNull();
    expect(visibleArea("Pune", null)).toBeNull();
    expect(visibleArea(null, null)).toBeNull();
    expect(visibleArea(null, "built")).toBeNull();
  });
});
