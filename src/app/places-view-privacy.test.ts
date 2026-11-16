import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");
const all = (readdirSync(SRC, { recursive: true }) as string[])
  .filter((f) => /\.(ts|tsx|mjs|js|css)$/.test(f) && !/\.test\.tsx?$/.test(f))
  .map((f) => ({ path: join("src", f), text: readFileSync(join(SRC, f), "utf8") }));
const hits = (needles: string[]) => all.filter((f) => needles.some((n) => f.text.includes(n))).map((f) => f.path).sort();
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("real-places view privacy scans", () => {
  it("AT7: no bounds or area place id leave the server", () => {
    const names = ["area_place_id", "area_south", "area_west", "area_north", "area_east", "area_bounds_at"];
    expect(names.filter((n) => read("src/lib/db/sessions.ts").includes(n))).toEqual([]);
    const allowed = ["src/lib/database.types.ts", "src/lib/db/create-session.ts", "src/lib/db/pool.ts"];
    expect(hits(names).filter((p) => !allowed.includes(p))).toEqual([]);
  });
  it("AT11: stored text and query are read only by the build", () => {
    const allowed = ["src/lib/database.types.ts", "src/lib/db/picks.ts", "src/lib/db/pool.ts"];
    expect(hits(["free_text", "place_query"]).filter((p) => !allowed.includes(p))).toEqual([]);
  });
  it("R6: area only via visibleArea", () => {
    const text = read("src/lib/session-view.ts");
    const stripped = text.replaceAll(/visibleArea\([^)]*\)/g, "");
    expect(text).toContain("visibleArea(session.areaText");
    expect(stripped).not.toContain("areaText");
  });
  it("AT37: pool rows carry no Google content", () => {
    const text = read("src/lib/db/pool.ts");
    const selects = [...text.matchAll(/\.from\("pool_cards"\)\s*\.select\(([^)]*)\)/g)].map((m) => m[1]);
    expect(selects.length).toBeGreaterThan(0);
    for (const sel of selects) {
      const cols = sel.replaceAll(/["'`\s]/g, "").split(",");
      expect(cols.every((c) => ["id", "place_id", "kind", "position"].includes(c))).toBe(true);
      for (const bad of ["name", "rating", "photo"]) expect(sel).not.toContain(bad);
    }
  });
});
