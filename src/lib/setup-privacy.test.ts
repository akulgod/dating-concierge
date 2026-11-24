import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
function dirFiles(dir: string): string[] {
  return (readdirSync(join(ROOT, dir), { recursive: true }) as string[])
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => join(dir, f));
}

describe("setup privacy scan", () => {
  it("AT13: setup answers never reach OpenAI or Google code", () => {
    const paths = [
      ...dirFiles("src/lib/llm"),
      ...dirFiles("src/lib/places"),
      "src/lib/flows/build-pool.ts",
      "src/lib/core/place-search.ts",
      "src/lib/core/pool.ts",
      "src/lib/db/pool.ts",
      "src/lib/ensure-pool.ts",
    ];
    expect(paths.length).toBeGreaterThanOrEqual(5);
    const needles = ["occasion", "time_block", "timeBlock", "time_start", "timeStart", "time_end", "timeEnd", "summaryLine", "core/setup", "plan_day", "planDay", "core/plan-day", "setup.day"];
    const bad = paths.filter((p) => {
      const text = readFileSync(join(ROOT, p), "utf8");
      return needles.some((n) => text.includes(n));
    });
    expect(bad).toEqual([]);
  });
});
