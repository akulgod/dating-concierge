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

  it("D7: hero header led by the still mark", () => {
    expect(src).toContain('mark="still"');
    expect(src).toContain('size="hero"');
    for (const s of ["emoji=", 'mark="match"', 'mark="landing"', "🎉"]) expect(src).not.toContain(s);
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

  it("D8/AT16: the entrance is dur-instant, under motion-safe only", () => {
    expect(src).toContain("motion-safe:duration-(--dur-instant)");
    expect(src).toContain("motion-safe:ease-out");
    expect(src).not.toMatch(/duration-\d/);
    expect(src).not.toContain("duration-[");
    expect(src).not.toMatch(/animate-|@keyframes|confetti|vibrate|new Audio/);
    expect(src).not.toMatch(/(?<!motion-safe:)(?:transition-\[|starting:)/);
    const css = readFileSync(new URL("../../../globals.css", import.meta.url), "utf8");
    expect(css).toMatch(/--dur-instant:\s*120ms/);
  });

  it("D4: never auto-dismisses", () => {
    expect(src).not.toMatch(/setTimeout|setInterval/);
  });

  it("A14/A16: the Tide sheet", () => {
    for (const s of ["backdrop:bg-surface", "bg-surface-raised", "rounded-card", "shadow-(--shadow-card)"]) {
      expect(src).toContain(s);
    }
    expect(src).not.toMatch(/ring-|bg-glass|backdrop-blur/);
    const stripped = src.replace("motion-safe:starting:opacity-0", "");
    expect(stripped).not.toMatch(/dark:|text-ink\/|bg-surface\/|opacity-\d/);
  });
});
