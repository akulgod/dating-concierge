import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(__dirname, "swipe-deck.tsx"), "utf8");
const HINT_OPEN =
  '<p aria-hidden="true" className="hidden text-caption text-ink-muted desktop:block">';

function count(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

describe("swipe deck keyboard", () => {
  it("arrow keys go through the shared rule", () => {
    expect(source).toContain('import { swipeForKey } from "@/lib/core/deck-keys";');
    expect(source).toContain("swipeForKey(e, e.target instanceof HTMLElement ? e.target : null)");
    expect(source).not.toContain('"ArrowRight"');
    expect(source).not.toContain('"ArrowLeft"');
  });

  it("the deck never cancels a key's browser action", () => {
    expect(source).not.toContain("preventDefault");
  });

  it("the keyboard hint", () => {
    expect(count(source, HINT_OPEN)).toBe(1);
    expect(count(source, "← Pass · Like →")).toBe(1);
    const at = source.indexOf(HINT_OPEN);
    expect(at).toBeGreaterThan(source.indexOf('kind="like"'));
    expect(at).toBeLessThan(source.indexOf("{saveFailed &&"));
  });

  it("the hint is text, not a control", () => {
    const line = source.split("\n").find((l) => l.includes(HINT_OPEN)) ?? "";
    expect(line).not.toBe("");
    for (const bad of ["tabIndex", "onClick", "href", "role=", "text-like", "text-pass", "brand", "animate-"]) {
      expect(line).not.toContain(bad);
    }
  });
});
