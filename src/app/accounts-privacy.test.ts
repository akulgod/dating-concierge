import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");
const all = (readdirSync(SRC, { recursive: true }) as string[])
  .filter((f) => /\.(ts|tsx|mjs|js|css)$/.test(f) && !/\.test\.tsx?$/.test(f))
  .map((f) => ({ path: join("src", f), text: readFileSync(join(SRC, f), "utf8") }));
const hits = (needles: string[], list = all) =>
  list.filter((f) => needles.some((n) => f.text.includes(n))).map((f) => f.path);

describe("accounts privacy scans", () => {
  it("AT12/A6: publishable key only in auth/env.ts", () => {
    expect(hits(["SUPABASE_" + "PUBLISHABLE_KEY"])).toEqual(["src/lib/auth/env.ts"]);
  });
  it("VERCEL_ENV only in auth/env.ts", () => {
    expect(hits(["VERCEL_" + "ENV"])).toEqual(["src/lib/auth/env.ts"]);
  });
  it("AT12: @supabase/ssr only in auth/supabase.ts", () => {
    expect(hits(["@supabase/" + "ssr"])).toEqual(["src/lib/auth/supabase.ts"]);
  });
  it("AT12: no browser module touches Supabase", () => {
    const client = all.filter((f) => /^\s*(\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*["']use client["']/.test(f.text));
    expect(client.length).toBeGreaterThan(0);
    // Type-only imports are erased at build time, so they don't count.
    const runtime = client.map((f) => ({ path: f.path, text: f.text.replace(/^import type [^\n]*$/gm, "") }));
    expect(hits(["@supabase/", "@/lib/auth", "NEXT_PUBLIC_SUPABASE_URL", "@/lib/db", "SUPABASE_"], runtime)).toEqual([]);
  });
  it("no NEXT_PUBLIC key", () => {
    expect(hits(["NEXT_PUBLIC_SUPABASE_" + "PUBLISHABLE", "NEXT_PUBLIC_SUPABASE_" + "ANON"])).toEqual([]);
  });
  it("AT17/R14: provider tokens never read", () => {
    expect(hits(["provider_" + "token", "provider_" + "refresh_token"])).toEqual([]);
  });
  it("R14/R8: no offline Google access", () => {
    const scoped = all.filter((f) => f.path.startsWith("src/lib/auth") || f.path.startsWith("src/app/account"));
    expect(hits(["access_" + "type", "off" + "line"], scoped)).toEqual([]);
  });
});
