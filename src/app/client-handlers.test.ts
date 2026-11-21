import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// A Server Component can't pass event handlers to the DOM: Next throws "Event handlers cannot
// be passed to Client Component props" at request time, which no build or typecheck catches.
// So any component file that sets an on*={…} prop must be a client module.
const APP = new URL(".", import.meta.url).pathname;

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return tsxFiles(path);
    return path.endsWith(".tsx") ? [path] : [];
  });
}

describe("event handlers live in client modules", () => {
  it("every .tsx under src/app with an on*={...} prop starts with \"use client\"", () => {
    const offenders = tsxFiles(APP).filter((file) => {
      const src = readFileSync(file, "utf8");
      return /\son[A-Z][A-Za-z]*=\{/.test(src) && !/^\s*["']use client["'];?/.test(src);
    });
    expect(offenders.map((f) => f.slice(APP.length))).toEqual([]);
  });
});
