import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync(new URL("./swipe-deck.tsx", import.meta.url), "utf8");

describe("swipe deck constants (regression guard)", () => {
  it("AT4: commit threshold is 100px", () => {
    expect(src).toContain("const THRESHOLD_PX = 100;");
  });
  it("AT4: flick is faster than 0.5px/ms and more than 30px", () => {
    expect(src).toContain("const FLICK_PX_PER_MS = 0.5;");
    expect(src).toContain("Math.abs(velocity) > FLICK_PX_PER_MS && Math.abs(delta) > 30");
  });
  it("AT4: fly-away is 600px in 220ms ease-out", () => {
    expect(src).toContain("const FLY_MS = 220;");
    expect(src).toContain('flying === "right" ? 600 : flying === "left" ? -600 : dx');
    expect(src).toContain("transform ${FLY_MS}ms ease-out");
  });
  it("AT4: rotation is dx/20", () => {
    expect(src).toContain("rotate(${offset / 20}deg)");
  });
  it("AT4: save backoff is 500, 1000, 2000 ms", () => {
    expect(src).toContain("const BACKOFF_MS = [500, 1000, 2000];");
  });
  it("AT4: next card waits at 95% scale and 80% opacity", () => {
    expect(src).toContain("scale-95 opacity-80");
  });
  it("R8: reduced motion advances instantly, ref guards stay", () => {
    expect(src).toContain('window.matchMedia("(prefers-reduced-motion: reduce)").matches');
    expect(src).toContain("if (!card || busy.current) return;");
    expect(src).toContain("indexRef.current += 1;");
  });
  it("D12: stamps follow the drag only; the top card can't take focus", () => {
    expect(src).toContain("style={{ opacity: dx > 0 ? overlay : 0 }}");
    expect(src).toContain("style={{ opacity: dx < 0 ? overlay : 0 }}");
    expect(src).not.toMatch(/tabIndex/);
    expect(src).toMatch(/>\s*YES\s*</);
    expect(src).toMatch(/>\s*NOPE\s*</);
  });
});
