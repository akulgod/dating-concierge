import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./place-photo.tsx", import.meta.url), "utf8");

describe("PlacePhoto", () => {
  it("a failed row photo stays failed when its row remounts", () => {
    expect(source.startsWith('"use client"')).toBe(true);

    const set = source.indexOf("const failedRowSrcs = new Set<string>()");
    const component = source.indexOf("export function PlacePhoto");
    expect(set).toBeGreaterThanOrEqual(0);
    expect(component).toBeGreaterThan(set);

    const initialiser = source.indexOf("useState(() =>");
    const has = source.indexOf("failedRowSrcs.has(src)");
    const add = source.indexOf("failedRowSrcs.add(src)");
    expect(initialiser).toBeGreaterThan(component);
    expect(has).toBeGreaterThan(initialiser);
    expect(source.slice(initialiser, has)).not.toContain(";");
    expect(add).toBeGreaterThan(component);

    const guard = source.indexOf('size === "row"', component);
    expect(guard).toBeGreaterThan(component);
    expect(has).toBeGreaterThan(guard);
    expect(add).toBeGreaterThan(source.indexOf('size === "row"', has));

    expect(source).toContain("setFailed(true)");
  });

  it("a row photo that failed before hydration is remembered too", () => {
    expect(source).toMatch(/img\?\.complete && img\.naturalWidth === 0\) fail\(\)/);
    expect(source).toContain("onError={fail}");
  });
});
