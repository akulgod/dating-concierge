import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";

describe("friend link privacy", () => {
  it("AT10 headers: no-store, same-origin referrer, noindex", async () => {
    const entries = await nextConfig.headers!();
    for (const source of ["/f/:code", "/f/:code/:path*"]) {
      const entry = entries.find((e) => e.source === source);
      expect(entry, source).toBeDefined();
      const get = (k: string) => entry!.headers.find((h) => h.key === k)?.value ?? "";
      expect(get("Cache-Control")).toContain("private");
      expect(get("Cache-Control")).toContain("no-store");
      expect(get("Referrer-Policy")).toBe("same-origin");
      expect(get("X-Robots-Tag")).toBe("noindex, nofollow");
    }
  });

  it("AT10 no cookies: the friend route never touches cookies", () => {
    const root = join(process.cwd(), "src/app/f");
    const files = (readdirSync(root, { recursive: true }) as string[]).filter(
      (f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) && statSync(join(root, f)).isFile(),
    );
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const text = readFileSync(join(root, f), "utf8");
      for (const n of ["cookies", "Set-Cookie", "set-cookie"]) expect(text.includes(n), `${f} ${n}`).toBe(false);
    }
  });
});
