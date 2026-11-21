import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync(new URL("./area-suggestions/route.ts", import.meta.url), "utf8");

describe("area-suggestions route source", () => {
  it("AT9: private, no-store", () => {
    expect(src).toContain("private, no-store");
    expect(src).toContain("nosniff");
    expect(src).toContain("no-referrer");
  });
  it("AT25: no cookie or session", () => {
    for (const s of ["cookies", "@/lib/db", "loadSessionView", "params"]) expect(src).not.toContain(s);
  });
  it("AT9/R27: no logging of its own", () => {
    expect(src).not.toContain("console.");
    expect(src.match(/logEvent/g)?.length).toBe(2); // import + injected
    expect(src).toContain("log: logEvent");
  });
  it("R26: uses the server-only wrapper", () => {
    expect(src).toContain("autocompleteAreasWithEnv");
    expect(src).toContain("handleAreaSuggest");
    for (const s of ["googleapis", "GOOGLE_PLACES_API_KEY", "searchParams"]) expect(src).not.toContain(s);
  });
  it("only GET", () => {
    expect(src).toMatch(/export async function GET\b/);
    expect(src).not.toMatch(/export (async )?(function|const) (POST|PUT|DELETE|PATCH)\b/);
  });
});
