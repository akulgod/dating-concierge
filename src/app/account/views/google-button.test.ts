import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const google = readFileSync(join(__dirname, "google-button.tsx"), "utf8");
const ui = readFileSync(join(__dirname, "../../s/[code]/views/ui.tsx"), "utf8");

describe("Google button", () => {
  it("is as tall as the primary Button", () => {
    const primary = ui.match(/const primaryButton =\s*"([^"]*)"/)?.[1] ?? "";
    const height = primary.split(/\s+/).find((c) => c.startsWith("min-h-"));
    expect(height).toBe("min-h-(--size-button)");
    expect(google).toContain(height);
  });

  it("uses only Google's colours", () => {
    const found = [...google.matchAll(/(?<![\w-])(?:bg|text|border|ring|fill|stroke|outline)-([a-z][\w-]*)/g)].map(
      (m) => m[0],
    );
    expect(found.length).toBeGreaterThan(0);
    for (const c of found) {
      expect(c.startsWith("bg-google-") || c.startsWith("border-google-") || ["text-google-text", "text-button"].includes(c)).toBe(true);
    }
  });

  it("keeps Google's spacing and press", () => {
    for (const t of ["px-3", "gap-[10px]", "rounded-pill", "text-button", "active:scale-96", "motion-reduce:scale-100", "motion-reduce:active:scale-100"]) {
      expect(google).toContain(t);
    }
    for (const t of ["disabled", "shadow-", "bg-glass", "bg-linear"]) expect(google).not.toContain(t);
  });
});
