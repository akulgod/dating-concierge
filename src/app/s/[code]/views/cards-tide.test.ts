import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const activity = read("activity-card.tsx");
const place = read("place-card.tsx");
const attribution = read("google-maps-attribution.tsx");
const action = read("action-button.tsx");
const globals = readFileSync(new URL("../../../globals.css", import.meta.url), "utf8");
const count = (s: string, sub: string) => s.split(sub).length - 1;

describe("Tide cards and action buttons", () => {
  it("R27: two-light art, neutral fallback", () => {
    for (const c of [
      '"art-food-drink"',
      '"art-entertainment"',
      '"art-active"',
      '"art-outdoors"',
      '"art-culture"',
      '"art-chill"',
      '"art-neutral"',
    ]) {
      expect(activity).toContain(c);
    }
    expect(activity).not.toContain("bg-linear");
    expect(activity).not.toMatch(/(?<![\w-])(?:from|via|to)-/);
    expect(count(globals, "@utility art-")).toBe(7);
  });

  it("R27/R32: card frames are raised, rounded and shadowed, with no line ring", () => {
    for (const src of [activity, place]) {
      expect(src).toContain("rounded-card bg-surface-raised");
      expect(src).toContain("shadow-(--shadow-card)");
      expect(src).not.toMatch(/ring-/);
    }
    expect(count(place, "p-6")).toBe(3);
    expect(place).not.toContain("p-5");
    expect(activity).toContain("p-6");
  });

  it("R33: the logo pull lives in the Google file", () => {
    expect(place).toContain("<CardLogoPull>");
    expect(place).not.toContain("-ms-");
    expect(attribution).toContain("export function CardLogoPull");
    expect(attribution).toContain("-ms-2.5");
  });

  it("R30: glass action buttons", () => {
    for (const c of [
      "size-(--size-action)",
      "bg-glass",
      "backdrop-blur-glass",
      "shadow-(--shadow-float)",
      "reduce-transparency:bg-surface-raised",
      "reduce-transparency:backdrop-filter-none",
      "active:scale-90",
      "motion-reduce:scale-100",
      // `active:scale-90` outranks a bare reduced-motion class while pressed, so the pressed state needs its own override.
      "motion-reduce:active:scale-100",
      "disabled:opacity-60",
      "text-3xl",
      '"text-like"',
      '"text-pass"',
    ]) {
      expect(action).toContain(c);
    }
    expect(action).not.toContain("border-");
    expect(action).not.toContain("shadow-(--shadow-button)");
    expect(action).toContain('aria-label={kind === "like" ? "Like" : "Pass"}');
  });
});
