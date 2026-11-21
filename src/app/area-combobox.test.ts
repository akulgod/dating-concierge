import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
const box = read("./area-combobox.tsx");
const hook = read("./use-area-suggestions.ts");
const form = read("./create-form.tsx");

describe("area combobox source", () => {
  it("AT21: ARIA combobox attributes", () => {
    for (const s of [
      'role="combobox"',
      'aria-autocomplete="list"',
      "aria-expanded={open}",
      "aria-controls=",
      "aria-activedescendant=",
      'role="listbox"',
      'role="option"',
      "aria-selected=",
    ]) {
      expect(box).toContain(s);
    }
  });

  it("AT21: polite live region", () => {
    expect(box).toContain('role="status"');
    expect(box).toContain('aria-live="polite"');
    expect(box).toContain("sr-only");
  });

  it("AT20: keyboard via comboKey and focus kept on click", () => {
    expect(box).toContain("comboKey(");
    expect(box).toContain("onMouseDown={(e) => e.preventDefault()}");
  });

  it("AT22: 48 px options and a non-colour marker", () => {
    for (const s of ["min-h-12", "border-l-4", "border-ink", "bg-surface-sunken"]) expect(box).toContain(s);
  });

  it("AT22/R20: no animation", () => {
    for (const s of ["animate-", "transition", "duration-"]) expect(box).not.toContain(s);
  });

  it("AT23: logo only while open", () => {
    expect(box).toMatch(/\{open && \(?\s*<div[^>]*>\s*<GoogleMapsLogo \/>/);
  });

  it("R9: placeId only when picked", () => {
    expect(box).toContain('{placeId && <input type="hidden" name="placeId"');
  });

  it("client modules", () => {
    expect(box.startsWith('"use client"')).toBe(true);
    expect(hook.startsWith('"use client"')).toBe(true);
  });

  it("R26: the browser calls only our endpoint", () => {
    for (const src of [box, hook]) {
      for (const s of ["googleapis", "maps.google", "http://", "https://"]) expect(src).not.toContain(s);
    }
    expect(hook).toContain("makeSuggestFetch");
  });

  it("R5: no location", () => {
    for (const src of [box, hook, form]) {
      for (const s of ["geolocation", "navigator.language", "Intl.DateTimeFormat"]) expect(src).not.toContain(s);
    }
  });

  it("AT20: Enter selects before the list is closed (select() returns null once closed)", () => {
    const sel = box.indexOf("if (r.select !== null) choose(r.select);");
    const close = box.indexOf("else if (r.open !== open) setOpen(r.open);");
    expect(sel).toBeGreaterThan(-1);
    expect(close).toBeGreaterThan(sel);
  });

  it("AT20: the active option is keyed to list contents, not array identity", () => {
    expect(box).toContain('list.map((s) => s.placeId).join("|")');
    expect(box).not.toContain("act.list === list");
  });
});
