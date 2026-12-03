import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const MAIN =
  '<main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">';
const PAGES = [
  { file: "src/app/account/page.tsx", current: "/account", loader: "loadAccountView" },
  {
    file: "src/app/account/interests/page.tsx",
    current: "/account/interests",
    loader: "loadInterestsView",
  },
  { file: "src/app/account/plans/page.tsx", current: "/", loader: "loadPlansView" },
  { file: "src/app/account/profiles/page.tsx", current: "/account/profiles", loader: "loadProfilesView" },
];

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return tsxFiles(p);
    return p.endsWith(".tsx") ? [p] : [];
  });
}

describe("account pages shell", () => {
  it("account page renders the shell around everything", () => {
    const src = read(PAGES[0].file);
    expect(src.split('<AppShell current="/account">').length - 1).toBe(1);
    expect(src).toContain("</AppShell>");
    expect(src).toContain('from "@/app/shell/app-nav"');
    expect(src).toContain(MAIN);
  });

  it("interests page renders the shell around everything", () => {
    const src = read(PAGES[1].file);
    expect(src.split('<AppShell current="/account/interests">').length - 1).toBe(1);
    expect(src).toContain("</AppShell>");
    expect(src).toContain('from "@/app/shell/app-nav"');
    expect(src).toContain(MAIN);
  });

  it("My Plans renders the shell with Plans current", () => {
    const src = read(PAGES[2].file);
    expect(src.split('<AppShell current="/">').length - 1).toBe(1);
    expect(src).toContain("</AppShell>");
    expect(src).toContain(MAIN);
  });

  it("Friends & groups renders the shell around everything", () => {
    const src = read(PAGES[3].file);
    expect(src.split('<SetupShell nav={<AppNav current="/account/profiles" />}>').length - 1).toBe(1);
    expect(src).toContain("</SetupShell>");
    expect(src).toContain('from "@/app/shell/app-nav"');
    expect(src).toContain(MAIN);
  });

  it("the nav is outside Suspense, so every view gets it", () => {
    for (const { file } of PAGES) {
      const s = read(file);
      const shell = s.includes("<SetupShell") ? "SetupShell" : "AppShell";
      const order = [
        `<${shell}`,
        "<main",
        "<Suspense",
        "</Suspense>",
        "</main>",
        `</${shell}>`,
      ].map((t) => s.indexOf(t));
      expect(order.every((i) => i >= 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
    }
  });

  it("one nav per screen", () => {
    const pages = PAGES.map((p) => join(process.cwd(), p.file));
    for (const f of tsxFiles(join(process.cwd(), "src/app/account"))) {
      if (pages.includes(f)) continue;
      expect(readFileSync(f, "utf8"), f).not.toMatch(/AppShell|AppNav|BottomNav/);
    }
  });

  it("pages stay request-time and uncached", () => {
    for (const { file, loader } of PAGES) {
      const s = read(file);
      expect(s).not.toMatch(/^\s*["']use cache/m);
      expect(s).toContain(loader);
    }
  });
});
