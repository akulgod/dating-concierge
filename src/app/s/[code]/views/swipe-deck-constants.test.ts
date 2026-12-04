import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync(new URL("./swipe-deck.tsx", import.meta.url), "utf8");
const tokens = JSON.parse(
  readFileSync(new URL("../../../../../.claude/features/design-system/reference/tokens.json", import.meta.url), "utf8"),
) as { duration: { tokens: { name: string; value: string }[] } };
const count = (s: string, sub: string) => s.split(sub).length - 1;

describe("swipe deck constants (regression guard)", () => {
  it("AT6: commit threshold is 100px", () => {
    expect(src).toContain("const THRESHOLD_PX = 100;");
  });
  it("AT6: flick is faster than 0.5px/ms and more than 30px", () => {
    expect(src).toContain("const FLICK_PX_PER_MS = 0.5;");
    expect(src).toContain("Math.abs(velocity) > FLICK_PX_PER_MS && Math.abs(delta) > 30");
  });
  it("AT6: fly-away is 600px over dur-fly on ease-out", () => {
    const fly = tokens.duration.tokens.find((t) => t.name === "dur-fly");
    expect(fly).toBeDefined();
    const ms = parseInt(fly!.value, 10);
    expect(ms).toBe(260);
    expect(src).toContain(`const FLY_MS = ${ms};`);
    expect(src).toContain('flying === "right" ? 600 : flying === "left" ? -600 : dx');
    expect(src).toContain('"transition-[transform,scale] duration-(--dur-fly) ease-out"');
    expect(src).not.toContain("ms ease-out");
    expect(src).not.toContain("${FLY_MS}ms");
  });
  it("AT6: rotation is offset ÷ 20", () => {
    expect(src).toContain("rotate(${offset / 20}deg)");
  });
  it("AT6: save backoff is 500, 1000, 2000 ms", () => {
    expect(src).toContain("const BACKOFF_MS = [500, 1000, 2000];");
  });
  it("AT6: the card lifts only while dragged and only with motion", () => {
    expect(src).toContain('"transition-none motion-safe:scale-102"');
    expect(count(src, "scale-102")).toBe(1);
  });
  it("AT6: short drags spring back; 200ms ease-out under reduced motion", () => {
    expect(src).toContain(
      '"transition-[transform,scale] duration-(--dur-settle) ease-spring motion-reduce:duration-[200ms] motion-reduce:ease-out"',
    );
  });
  it("AT6: the next card grows with the drag, only with motion", () => {
    expect(src).toContain("const overlay = Math.min(Math.abs(dx) / THRESHOLD_PX, 1);");
    expect(src).toContain("const grow = flying ? 1 : overlay;");
    expect(src).toContain('"--grow": grow');
    expect(src).toContain("motion-safe:scale-[calc(0.95+0.05*var(--grow))]");
    expect(src).toContain("motion-safe:opacity-[calc(0.8+0.2*var(--grow))]");
    expect(src).not.toContain("scale-95 opacity-80");
    expect(src).not.toMatch(/(?<!motion-safe:)(?:scale|opacity)-\[calc/);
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
    const stamps = src.match(/className="[^"]*text-stamp[^"]*"/g) ?? [];
    expect(stamps).toHaveLength(2);
    for (const s of stamps) {
      for (const c of ["rounded-pill", "border-3", "bg-surface-raised"]) expect(s).toContain(c);
    }
    expect(src).not.toContain("rounded-sm");
  });
  it("R7/R24: deck height", () => {
    expect(src).toContain("h-[min(var(--size-deck),60vh)]");
  });
});
