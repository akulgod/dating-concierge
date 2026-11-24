import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const ROUTE = "src/app/s/[code]/card/[card]/route.ts";
const LOADER = "src/lib/place-view-loader.ts";
const count = (s: string, needle: string) => s.split(needle).length - 1;

describe("real-places place details privacy", () => {
  it("AT8 card route gate", () => {
    const src = read(ROUTE);
    const load = src.indexOf("loadPlaceViews(");
    expect(load).toBeGreaterThan(-1);
    for (const s of ["loadSessionView(", 'state.view !== "swipe"', "state.pool", "state.remaining.includes("]) {
      const at = src.indexOf(s);
      expect(at, s).toBeGreaterThan(-1);
      expect(at, s).toBeLessThan(load);
    }
    expect(src).not.toMatch(/from\s+["'][^"']*(places\/details|google)[^"']*["']/);
  });

  it("AT37: details are never stored", () => {
    const loader = read(LOADER);
    expect(loader).not.toMatch(/from\s+["']@\/lib\/db\//);
    for (const s of ["use cache", "unstable_cache", "new Map(", "globalThis"]) expect(loader).not.toContain(s);
    const route = read(ROUTE);
    for (const s of ["insert", "upsert", "update(", "rpc("]) expect(route).not.toContain(s);
  });

  it("AT35/AT54: one details request per card", () => {
    expect(count(read(LOADER), "getPlaceDetailsWithEnv(")).toBe(1);
    const route = read(ROUTE);
    expect(count(route, "loadPlaceViews(")).toBe(1);
    expect(route).toContain("cards: [ref]");
  });

  it("AT7: the card JSON has no area data", () => {
    const route = read(ROUTE);
    for (const s of ["area", "bounds", "areaText"]) expect(route).not.toContain(s);
  });

  it("AT55: every unavailable view logs the fixed event", () => {
    const loader = read(LOADER);
    expect(loader).toMatch(/if \(view\.status === "unavailable"\) logEvent\("places_details_failed"\)/);
    expect(loader).toContain("d.ok ? d.value : null");
    expect(loader).not.toContain("throw");
  });

  it("R33: fixed log only", () => {
    const loader = read(LOADER);
    expect(count(loader, "logEvent(")).toBe(1);
    expect(loader).toContain('logEvent("places_details_failed")');
    expect(loader).not.toContain("console.");
    expect(read(ROUTE)).not.toContain("console.");
  });

  it("AT21/AT23: the card route keeps today's mask", () => {
    const route = read(ROUTE);
    expect(route).toContain("loadPlaceViews(");
    expect(route).not.toContain("loadPlaceDetailsViews");
    expect(route).not.toContain("hours");
    const loader = read(LOADER);
    const body = loader.slice(loader.indexOf("export async function loadPlaceViews("));
    expect(body).toContain("hours: false");
  });

  it("AT22: the loader never stores or exposes hours", () => {
    const loader = read(LOADER);
    expect(loader).toContain("d.ok ? d.value.hours ?? null : null");
    expect(loader).not.toMatch(/from\s+["']@\/lib\/db\//);
    expect(count(loader, "logEvent(")).toBe(1);
    expect(loader).not.toContain("console.");
  });
});
