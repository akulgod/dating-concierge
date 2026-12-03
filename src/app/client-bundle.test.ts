import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// A client module that reaches node:crypto, through any chain of value imports, makes the
// bundler ship a browser crypto polyfill (hundreds of KB) to every page that loads it.
// "use server" files stop the walk: the client gets only a reference to their actions.
const SRC = new URL("../", import.meta.url).pathname;
const APP = join(SRC, "app");
const CRYPTO = new Set(["node:crypto", "crypto"]);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const read = (file: string) => readFileSync(file, "utf8");
// Next allows comments before a directive, so skip them first.
const directive = (src: string, name: string) =>
  new RegExp(`^(?:\\s|//[^\\n]*|/\\*[\\s\\S]*?\\*/)*["']use ${name}["']`).test(src);

// Value imports only: `import type`, `export type` and named lists of nothing but `type` names
// are erased at build time and ship nothing.
function specifiers(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/(?:^|[;\n])\s*(import|export)\s+(type\s+)?([^;]*?)\s*from\s+["']([^"']+)["']/g)) {
    if (m[2]) continue;
    const names = m[3].match(/^\{([^}]*)\}$/);
    const listed = names?.[1].split(",").map((n) => n.trim()).filter(Boolean) ?? [];
    if (listed.length > 0 && listed.every((n) => n.startsWith("type "))) continue;
    out.push(m[4]);
  }
  for (const m of src.matchAll(/(?:^|[;\n])\s*import\s+["']([^"']+)["']/g)) out.push(m[1]);
  for (const m of src.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) out.push(m[1]);
  return out;
}

/** The source file for a project import; null for a package; throws if a project import can't be found. */
function resolveSpec(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null;
  const found = [`${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find(existsSync);
  // Failing loudly keeps an import the walker can't follow from hiding a chain.
  if (!found) throw new Error(`client-bundle walker can't resolve "${spec}" from ${relative(SRC, from)}`);
  return found;
}

/** Import chains from `entry` to node:crypto, one per crypto-importing module reached. */
function cryptoChains(entry: string): string[] {
  const parent = new Map<string, string | null>([[entry, null]]);
  const queue = [entry];
  const chains: string[] = [];
  const chainTo = (file: string) => {
    const path: string[] = [];
    for (let at: string | null = file; at !== null; at = parent.get(at) ?? null) path.unshift(relative(SRC, at));
    return path.join(" -> ");
  };
  while (queue.length > 0) {
    const file = queue.shift()!;
    for (const spec of specifiers(read(file))) {
      if (CRYPTO.has(spec)) {
        chains.push(`${chainTo(file)} -> ${spec}`);
        continue;
      }
      const target = resolveSpec(file, spec);
      if (target === null || parent.has(target) || directive(read(target), "server")) continue;
      parent.set(target, file);
      queue.push(target);
    }
  }
  return chains;
}

describe("client bundle", () => {
  it("finds a crypto import through a chain of core modules", () => {
    // Guards the walker itself: core/account imports node:crypto.
    expect(cryptoChains(join(SRC, "lib/core/account.ts"))).toContain("lib/core/account.ts -> node:crypto");
    expect(specifiers('import { type A, type B } from "./x";\nimport type C from "./y";')).toEqual([]);
    expect(specifiers('import { a, type B } from "./x";\nexport { c } from "./y";\nimport {} from "./z";')).toEqual(["./x", "./y", "./z"]);
    expect(directive('// A comment\n/* another */\n"use client";', "client")).toBe(true);
  });

  it("client modules never reach node:crypto, directly or through anything they import", () => {
    const clients = sources(APP).filter((f) => directive(read(f), "client"));
    expect(clients.length).toBeGreaterThan(0);
    expect(clients.flatMap(cryptoChains)).toEqual([]);
  });
});
