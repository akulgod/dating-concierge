import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(join(__dirname, f), "utf8");
const button = read("action-button.tsx");
const popup = read("match-popup.tsx");

const HELD_ENTER =
  /onKeyDown=\{\(e\) => \{\s*if \(isHeldEnter\(e\)\) e\.preventDefault\(\);\s*\}\}/;

const CLASS_NAME =
  'className={`inline-flex size-(--size-action) items-center justify-center rounded-pill bg-glass text-3xl leading-none shadow-(--shadow-float) backdrop-blur-glass backdrop-saturate-160 transition-transform duration-(--dur-press) ease-spring active:scale-90 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100 motion-reduce:active:scale-100 reduce-transparency:bg-surface-raised reduce-transparency:backdrop-filter-none ${kind === "like" ? "text-like" : "text-pass"}`}';

describe("Pass and Like keys", () => {
  it("Pass and Like are client buttons", () => {
    expect(button.startsWith('"use client";')).toBe(true);
  });

  it("Pass and Like name their arrow keys", () => {
    expect(button).toContain(
      'aria-keyshortcuts={kind === "like" ? LIKE_KEY : PASS_KEY}',
    );
    expect(button).toMatch(
      /import \{[^}]*\bLIKE_KEY\b[^}]*\bPASS_KEY\b[^}]*\} from "@\/lib\/core\/deck-keys"/,
    );
    expect(button).toContain('aria-label={kind === "like" ? "Like" : "Pass"}');
    const omit = button.match(/Omit<ComponentProps<"button">, ([^>]*)>/)![1];
    expect(omit).toContain('"aria-keyshortcuts"');
    expect(omit).toContain('"onKeyDown"');
  });

  it("a held Enter clicks Pass or Like once", () => {
    expect(button).toMatch(HELD_ENTER);
    expect(button.indexOf("onKeyDown=")).toBeGreaterThan(
      button.indexOf("{...props}"),
    );
  });

  it("no visual change", () => {
    expect(button).toContain(CLASS_NAME);
    expect(button).toContain("♥");
    expect(button).toContain("✕");
  });

  it("a held Enter doesn't dismiss the match pop-up", () => {
    expect(popup).toContain("<dialog");
    expect(popup).toMatch(HELD_ENTER);
    expect(popup).toContain('import { isHeldEnter } from "@/lib/core/deck-keys"');
  });
});
