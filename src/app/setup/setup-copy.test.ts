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

  it("copy: Occasion", () => {
    const s = read("setup-flow.tsx");
    for (const t of ["What's the occasion?", "stepIndicator(", "OCCASIONS"]) expect(s).toContain(t);
  });

  it("AT9/AT58: Where form has no storage or URL", () => {
    const s = readFileSync(new URL("../create-form.tsx", dir), "utf8");
    for (const b of ["localStorage", "sessionStorage", "history.", "useRouter"]) expect(s).not.toContain(b);
  });

  it("AT60: dead ends open an empty setup", () => {
    const s = readFileSync(new URL("../s/[code]/views/dead-end.tsx", dir), "utf8");
    expect(s).toContain('<SetupLauncher label="Start a new one"');
    expect(s).not.toContain("prefill=");
    expect(s).not.toContain('href="/"');
  });
});
