import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync(new URL("./match-popup.tsx", import.meta.url), "utf8");
const count = (s: string) => src.split(s).length - 1;

describe("match popup", () => {
  it("AT1: copy as written", () => {
    for (const s of ["It's a match!", "They'll see it when you're both done.", "Keep swiping", "Keep going"]) {
      expect(src).toContain(s);
    }
    expect(count('"It\'s a match!"')).toBe(1);
    expect(count('"They\'ll see it when you\'re both done."')).toBe(1);
    expect(count('"Keep swiping"')).toBe(1);
    expect(count('"Keep going"')).toBe(1);
    expect(src).toContain("`It's a match! You both said yes to ${activity.title}.`");
    expect(src).toContain("You both said yes to <span");
  });

  it("AT1/R7: hero header with the party lead", () => {
    expect(src).toContain('emoji="🎉"');
    expect(src).toContain('size="hero"');
  });

  it("R7: art tile and one primary button", () => {
    expect(src).toContain("categoryArt(activity.category)");
    expect(count("<PrimaryButton")).toBe(1);
    expect(src).not.toContain("SecondaryButton");
  });

  it("AT15: modal, Escape, focus, label", () => {
    for (const s of ["showModal()", "onCancel", "preventDefault()", "autoFocus", "aria-label={announcement}"]) {
      expect(src).toContain(s);
    }
  });

  it("AT16/R10: motion only under motion-safe and at most 200 ms", () => {
    expect(src).toContain("motion-safe:duration-200");
    expect(src).not.toMatch(/duration-(?:[3-9]\d\d|\d{4,})/);
    expect(src).not.toMatch(/animate-|@keyframes|confetti|vibrate|new Audio/);
    expect(src).not.toMatch(/(?<!motion-safe:)(?:transition-\[|starting:)/);
  });

  it("D4: never auto-dismisses", () => {
    expect(src).not.toMatch(/setTimeout|setInterval/);
  });

  it("A1/D5: tokens only", () => {
    for (const s of ["backdrop:bg-surface", "bg-surface-raised", "ring-line", "shadow-(--shadow-card)"]) {
      expect(src).toContain(s);
    }
    const stripped = src.replace("motion-safe:starting:opacity-0", "");
    expect(stripped).not.toMatch(/dark:|text-ink\/|bg-surface\/|opacity-\d/);
  });
});
