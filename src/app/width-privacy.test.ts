import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const srcDir = new URL("../", import.meta.url);

const files = readdirSync(srcDir, { recursive: true, encoding: "utf8" })
  .filter((p) => /\.tsx?$/.test(p) && !p.endsWith(".test.ts"))
  .sort()
  .map((rel) => ({ rel, text: readFileSync(new URL(rel, srcDir), "utf8") }));

const CASE_INSENSITIVE = /user-agent|sec-ch-/i;
const EXACT = /userAgent|innerWidth|outerWidth|screen\.width|devicePixelRatio/;
const MATCH_MEDIA_WIDTH = /matchMedia\([^\n]*width/;

function readsWidth(text: string): boolean {
  return CASE_INSENSITIVE.test(text) || EXACT.test(text) || MATCH_MEDIA_WIDTH.test(text);
}

describe("width privacy", () => {
  it("the app never reads the user agent, client hints or the window size", () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((f) => readsWidth(f.text)).map((f) => f.rel)).toEqual([]);
  });

  it("analytics is the one mounted script, with no events", () => {
    expect(
      files.filter((f) => f.text.includes("@vercel/analytics")).map((f) => f.rel),
    ).toEqual(["app/analytics.tsx"]);
    expect(files.filter((f) => f.text.includes("track(")).map((f) => f.rel)).toEqual([]);
  });

  it("the scan catches samples", () => {
    for (const text of [
      'headers().get("user-agent")',
      'req.headers.get("Sec-CH-UA-Mobile")',
      "navigator.userAgent",
      "window.innerWidth",
      'matchMedia("(min-width: 1024px)")',
    ]) {
      expect(readsWidth(text), text).toBe(true);
    }
    expect(readsWidth('window.matchMedia("(prefers-reduced-motion: reduce)")')).toBe(false);
  });
});
