import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");
function files(dir: string): { path: string; text: string }[] {
  return (readdirSync(join(SRC, dir), { recursive: true }) as string[])
    .filter((f) => /\.(ts|tsx|mjs|js|css)$/.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => ({ path: join("src", dir, f), text: readFileSync(join(SRC, dir, f), "utf8") }));
}
const hits = (list: { path: string; text: string }[], needles: string[]) =>
  list.filter((f) => needles.some((n) => f.text.includes(n))).map((f) => f.path);

describe("real-places privacy scans", () => {
  it("AT46/AT47: key only in places/server.ts", () => {
    expect(hits(files("."), ["GOOGLE_PLACES_API_KEY"])).toEqual(["src/lib/places/server.ts"]);
  });
  it("AT47: no NEXT_PUBLIC_GOOGLE", () => {
    const all = (readdirSync(SRC, { recursive: true }) as string[])
      .filter((f) => /\.\w+$/.test(f))
      .map((f) => ({ path: f, text: readFileSync(join(SRC, f), "utf8") }));
    // This test file names the string it scans for, so it is excluded by splitting the literal.
    expect(hits(all.filter((f) => !f.path.endsWith("places-privacy.test.ts")), ["NEXT_PUBLIC_" + "GOOGLE"])).toEqual([]);
  });
  it("AT33: no Google hosts in src/app", () => {
    expect(hits(files("app"), ["googleapis.com", "googleusercontent.com", "gstatic.com"])).toEqual([]);
  });
  it("R7: no geolocation", () => {
    const all = (readdirSync(SRC, { recursive: true }) as string[])
      .filter((f) => /\.\w+$/.test(f) && !f.endsWith("places-privacy.test.ts"))
      .map((f) => ({ path: f, text: readFileSync(join(SRC, f), "utf8") }));
    expect(hits(all, ["navigator.geolocation", "getCurrentPosition"])).toEqual([]);
  });
  it("R33: the Google client never logs, except the beta call logger", () => {
    const client = files("lib/places").filter((f) => !/logging-fetch(\.test)?\.ts$/.test(f.path));
    expect(hits(client, ["console.", "logEvent"])).toEqual([]);
    expect(hits(files("lib/places"), ["console."])).toEqual(["src/lib/places/logging-fetch.ts"]);
  });
});
