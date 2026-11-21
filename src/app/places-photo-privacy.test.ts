import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const ROUTE = "src/app/s/[code]/photo/[card]/route.ts";

function files(dir: string): { path: string; text: string }[] {
  return (readdirSync(join(ROOT, dir), { recursive: true }) as string[])
    .filter((f) => /\.(ts|tsx|mjs|js|css|sql)$/.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => ({ path: join(dir, f), text: read(join(dir, f)) }));
}

describe("real-places photo endpoint privacy", () => {
  it("AT34: the route gates before Google", () => {
    const src = read(ROUTE);
    const gate = src.indexOf("canServePhoto(");
    expect(gate).toBeGreaterThan(-1);
    for (const call of ["fetchPhotoMediaWithEnv(", "fetchAvatarWithEnv("]) {
      expect(src.indexOf(call)).toBeGreaterThan(gate);
    }
    expect(src).not.toMatch(/from\s+["']@\/lib\/places\/(details|google)["']/);
    expect(src).not.toMatch(/from\s+["']\.{1,2}\/.*(details|google)["']/);
    expect(src).not.toContain("getPlaceDetails");
  });

  it("AT34: no caching", () => {
    const src = read(ROUTE);
    expect(src).toContain("private, no-store");
    for (const s of ["use cache", "revalidate", "s-maxage"]) expect(src).not.toContain(s);
  });

  it("R28: referrer policy", () => {
    const cfg = read("next.config.ts");
    expect(cfg).toContain("Referrer-Policy");
    expect(cfg).toContain('value: "same-origin"');
    // no-referrer would make pre-hydration form posts send Origin: null, which Next rejects.
    expect(cfg).not.toContain('value: "no-referrer"');
    expect(cfg).toContain('"/s/:code/:path*"');
  });

  it("AT33: photo names never stored", () => {
    const migrations = (readdirSync(join(ROOT, "supabase/migrations")) as string[]).filter((f) =>
      f.endsWith("_real_places.sql"),
    );
    expect(migrations.length).toBeGreaterThan(0);
    for (const m of migrations) expect(read(join("supabase/migrations", m))).not.toContain("photo_name");
    expect(files("src").filter((f) => f.text.includes("photo_name")).map((f) => f.path)).toEqual([]);
    // Photo URLs are built only by photoSrc (src/lib/core/place-view.ts) around a sealed token;
    // the route itself names its own path only in its RouteContext type.
    const builders = files("src/app").filter((f) => f.path !== ROUTE && f.text.includes("/photo/"));
    expect(builders.map((f) => f.path)).toEqual([]);
  });

  it("R33: no logging of refs", () => {
    for (const p of [ROUTE, "src/lib/photo-gate.ts", "src/lib/db/photo.ts", "src/lib/places/photo-token.ts"]) {
      expect(read(p)).not.toContain("console.");
    }
    expect(read(ROUTE).match(/logEvent\([^)]*\)/g)).toEqual(['logEvent("places_photo_failed")']);
  });
});
