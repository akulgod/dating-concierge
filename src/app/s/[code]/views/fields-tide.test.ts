import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(join(__dirname, f), "utf8");
const count = (s: string, needle: string) => s.split(needle).length - 1;

describe("fields, tiles and the link well", () => {
  it("single-line fields are pills, the textarea is rounded", () => {
    const src = read("text-field.tsx");
    expect(count(src, "rounded-pill")).toBe(2);
    expect(count(src, "min-h-26")).toBe(1);
    expect(count(src, "rounded-md")).toBe(1);
    const classes = src.match(/className="[^"]*border-\[1\.5px\][^"]*"/g) ?? [];
    expect(classes).toHaveLength(3);
    for (const c of classes) {
      for (const t of [
        "border-[1.5px]",
        "border-line-strong",
        "bg-surface-raised",
        "focus:border-ink",
        "placeholder:text-ink-muted",
        "duration-(--dur-instant)",
        "disabled:opacity-60",
      ]) {
        expect(c).toContain(t);
      }
    }
    expect(src).not.toContain("border-2");
    expect(src).not.toMatch(/duration-\d/);
  });

  it("errors stay below, in danger, as alerts", () => {
    expect(count(read("text-field.tsx"), 'role="alert" className="text-body-sm text-danger"')).toBe(2);
  });

  it("tiles are sunken or raised with an ink ring, never cobalt", () => {
    const src = read("pick-tile.tsx");
    for (const t of [
      "min-h-24",
      "rounded-md",
      "border-2",
      "active:scale-96",
      "disabled:opacity-60",
      "motion-reduce:scale-100",
      "motion-reduce:active:scale-100",
      "duration-(--dur-press) ease-spring",
      '"border-ink bg-surface-raised"',
      '"border-transparent bg-surface-sunken"',
      "bg-ink",
    ]) {
      expect(src).toContain(t);
    }
    expect(src).not.toMatch(/brand|bg-linear|from-|ring-/);
  });

  it("the link well is a sunken rounded box", () => {
    for (const f of ["share-controls.tsx", "nudge-button.tsx"]) {
      const src = read(f);
      expect(src).toContain("rounded-md bg-surface-sunken p-4 text-body-sm text-ink");
      expect(src).not.toContain("px-4 py-3");
    }
  });

  it("Copy link and Share are secondary", () => {
    const src = read("share-controls.tsx");
    expect(src).toContain("<SecondaryButton onClick={copy}");
    expect(src).toContain("<SecondaryButton onClick={share}>");
  });
});
