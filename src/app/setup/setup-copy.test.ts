import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dir = new URL("./", import.meta.url);
const read = (f: string) => readFileSync(new URL(f, dir), "utf8");

describe("setup screens", () => {
  it("AT3: tiles are buttons and the heading takes focus", () => {
    const s = read("choice-screen.tsx");
    for (const t of ["<PickTile", "tabIndex={-1}", ".focus(", 'role="group"']) expect(s).toContain(t);
  });

  it("copy: When", () => {
    const s = read("when-step.tsx");
    for (const t of ["When are we doing this?", '"From"', '"Until"', "Lock it in", "Pick between 1 and 12 hours.", "formatWindow", "TIME_OPTIONS"])
      expect(s).toContain(t);
  });

  it("AT6: the error is an alert", () => {
    const s = read("when-step.tsx");
    expect(s).toContain('role="alert"');
    expect(s).toContain("isValidWindow");
  });

  it("R7: no URL or storage", () => {
    const banned = ["useRouter", "router.", "history.", "useSearchParams", "localStorage", "sessionStorage", "document.title", "window.location"];
    for (const f of readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"))) {
      const s = read(f);
      for (const b of banned) expect(s, `${f} ${b}`).not.toContain(b);
    }
  });
});
