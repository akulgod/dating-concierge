import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// core/account imports node:crypto, so a client module reaching it, directly or through the
// core modules it imports, would ship that code to the browser.
const SRC = new URL("../", import.meta.url).pathname;
const APP = join(SRC, "app");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}
// Type-only imports are erased at build time and ship nothing.
const specifiers = (src: string) =>
  [...src.matchAll(/import\s+(type\s+)?[^;]*?from\s+["']([^"']+)["']/g)].filter((m) => !m[1]).map((m) => m[2]);
const coreFile = (spec: string): string | null => {
  const base = join(SRC, "lib/core", spec.replace("@/lib/core/", ""));
  return [`${base}.ts`, `${base}.tsx`].find(existsSync) ?? null;
};
const reachesAccount = (spec: string) => spec === "@/lib/core/account" || spec === "./account";

describe("client bundle", () => {
  it("client modules never import core/account, directly or through the core modules they import", () => {
    const clients = sources(APP).filter((f) => /^\s*["']use client["']/.test(readFileSync(f, "utf8")));
    expect(clients.length).toBeGreaterThan(0);
    const offenders: string[] = [];
    for (const file of clients) {
      for (const spec of specifiers(readFileSync(file, "utf8"))) {
        if (reachesAccount(spec)) offenders.push(`${file} -> ${spec}`);
        if (!spec.startsWith("@/lib/core/")) continue;
        const target = coreFile(spec);
        if (target === null) continue;
        for (const inner of specifiers(readFileSync(target, "utf8"))) {
          if (inner === "./account") offenders.push(`${file} -> ${spec} -> ${inner}`);
        }
      }
    }
    expect(offenders.map((o) => o.replace(SRC, ""))).toEqual([]);
  });
});
