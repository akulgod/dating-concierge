import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(join(__dirname, f), "utf8");
const count = (s: string, needle: string) => s.split(needle).length - 1;
const blocks = (s: string) =>
  [...s.matchAll(/<ScreenActions>([\s\S]*?)<\/ScreenActions>/g)].map((m) => m[1]);

describe("session views", () => {
  it("keep their lead emoji and draw no mark", () => {
    expect(read("join.tsx")).toContain('emoji="🎲"');
    expect(read("share.tsx")).toContain('emoji="💌"');
    expect(read("picks.tsx")).toContain('emoji="✨"');
    expect(read("waiting-picks.tsx")).toContain('emoji="⏳"');
    expect(count(read("waiting.tsx"), 'emoji="✅"')).toBe(3);
    expect(count(read("waiting-pool.tsx"), 'emoji="✅"')).toBe(3);
    const dead = read("dead-end.tsx");
    for (const e of ["🔍", "⌛", "👯"]) expect(dead).toContain(`emoji="${e}"`);
    for (const f of ["join", "share", "picks", "waiting-picks", "waiting", "waiting-pool", "dead-end"]) {
      expect(read(`${f}.tsx`)).not.toContain("mark=");
    }
  });

  it("put the trailing buttons in the bottom group", () => {
    for (const f of ["join.tsx", "moved.tsx", "share.tsx", "picks-form.tsx"]) {
      expect(count(read(f), "<ScreenActions>")).toBe(1);
    }
    for (const f of ["waiting.tsx", "waiting-pool.tsx"]) {
      expect(count(read(f), "<ScreenActions>")).toBe(3);
    }
    for (const f of ["share.tsx", "waiting.tsx", "waiting-pool.tsx"]) {
      const src = read(f);
      const inGroups = blocks(src).reduce((n, b) => n + count(b, "<SaveButton code={code} />"), 0);
      expect(inGroups).toBe(count(src, "<SaveButton code={code} />"));
      expect(inGroups).toBeGreaterThan(0);
    }
  });

  it("keep the share controls, including Start, in the group", () => {
    const [group] = blocks(read("share.tsx"));
    expect(group).toContain("<ShareControls");
  });

  it("show the picks error after Continue inside the group", () => {
    const [group] = blocks(read("picks-form.tsx"));
    expect(group.indexOf('type="submit"')).toBeGreaterThan(-1);
    expect(group.indexOf('type="submit"')).toBeLessThan(group.indexOf('role="alert"'));
  });

  it("let the roots fill the column", () => {
    const root = "flex w-full flex-1 flex-col items-center gap-6";
    expect(read("share.tsx")).toContain(root);
    expect(read("picks.tsx")).toContain(root);
    expect(count(read("waiting.tsx"), root)).toBe(3);
    expect(count(read("waiting-pool.tsx"), root)).toBe(3);
    expect(read("picks-form.tsx")).toContain("flex w-full flex-1 flex-col gap-6");
  });
});
