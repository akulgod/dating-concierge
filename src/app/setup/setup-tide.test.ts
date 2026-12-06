import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

describe("setup flow in Tide", () => {
  it("the area dropdown is flat and solid", () => {
    const src = read("area-combobox.tsx");
    expect(src).toContain("rounded-md border-[1.5px] border-line-strong bg-surface-raised");
    expect(src).not.toMatch(/shadow-/);
    expect(src).not.toMatch(/bg-glass|backdrop-blur/);
    expect(src).not.toContain("border-2 border-line-strong");
  });

  it("choice screens end with one bottom group", () => {
    const src = read("setup/choice-screen.tsx");
    for (const s of [
      "actions?: ReactNode",
      "<ScreenActions>",
      "{actions}",
      "flex w-full flex-1 flex-col items-center gap-6",
    ])
      expect(src).toContain(s);
    expect(src.indexOf("{actions}")).toBeLessThan(src.indexOf(">Back<"));
  });

  it("the Who stepper stays side by side", () => {
    const src = read("setup/who-step.tsx");
    for (const s of [
      "flex w-full items-center gap-6",
      'aria-label="Fewer people"',
      'aria-label="More people"',
      'aria-live="polite" className="text-title text-ink"',
    ])
      expect(src).toContain(s);
    expect(src.indexOf("actions={")).toBeGreaterThan(-1);
    expect(src.indexOf("actions={")).toBeLessThan(src.indexOf("That's us"));
  });

  it("time selects are pills", () => {
    const src = read("setup/when-step.tsx");
    expect(src).toContain("rounded-pill border-[1.5px] border-line-strong bg-surface-raised");
    expect(src).toContain("focus:border-ink");
    expect(src).not.toContain("rounded-md");
    expect(src).not.toContain("border-2");
    expect(src.indexOf("actions={")).toBeGreaterThan(-1);
    expect(src.indexOf("actions={")).toBeLessThan(src.indexOf("Lock it in"));
  });

  it("Start and Back sit at the bottom of Where", () => {
    const src = read("create-form.tsx");
    expect(src.split("<ScreenActions>").length - 1).toBe(1);
    const group = src.slice(src.indexOf("<ScreenActions>"), src.indexOf("</ScreenActions>"));
    expect(group).toContain('type="submit"');
    expect(group.indexOf("Back")).toBeGreaterThan(group.indexOf('type="submit"'));
  });

  it("setup screens never render the app nav", () => {
    for (const f of ["setup/choice-screen.tsx", "setup/who-step.tsx", "setup/when-step.tsx", "create-form.tsx"]) {
      const src = read(f);
      expect(src).not.toContain("AppNav");
      expect(src).not.toContain("BottomNav");
    }
  });
});
