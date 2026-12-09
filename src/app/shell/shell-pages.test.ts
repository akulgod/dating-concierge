import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const MAIN = "<main className={SCREEN_MAIN}>";
const BODY = "<div className={SCREEN_BODY}>";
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
    expect(src).toContain(BODY);
  });

  it("interests page renders the shell around everything", () => {
    const src = read(PAGES[1].file);
    expect(src.split('<AppShell current="/account/interests">').length - 1).toBe(1);
    expect(src).toContain("</AppShell>");
    expect(src).toContain('from "@/app/shell/app-nav"');
    expect(src).toContain(MAIN);
    expect(src).toContain(BODY);
  });

  it("My Plans renders the shell with Plans current", () => {
    const src = read(PAGES[2].file);
    expect(src.split('<AppShell current="/">').length - 1).toBe(1);
    expect(src).toContain("</AppShell>");
    expect(src).toContain(MAIN);
    expect(src).toContain(BODY);
  });

  it("Friends & groups renders the shell around everything", () => {
    const src = read(PAGES[3].file);
    expect(src.split('<SetupShell top={<AppTopNav current="/account/profiles" />} nav={<AppNav current="/account/profiles" />}>').length - 1).toBe(1);
    expect(src).toContain("</SetupShell>");
    expect(src).toContain('from "@/app/shell/app-nav"');
    expect(src).toContain(MAIN);
    expect(src).toContain(BODY);
  });

  it("both nav forms on the five nav screens", () => {
    expect(read("src/app/page.tsx")).toContain(
      '<LandingShell top={<AppTopNav current="/" />} nav={<AppNav current="/" />}>',
    );
    expect(read("src/app/account/profiles/page.tsx")).toContain(
      '<SetupShell top={<AppTopNav current="/account/profiles" />} nav={<AppNav current="/account/profiles" />}>',
    );
  });

  it("the Tide column", () => {
    const col = read("src/app/screen-column.ts");
    const main = col.match(/SCREEN_MAIN =\s*"([^"]*)"/)?.[1] ?? "";
    for (const c of [
      "max-w-(--size-column)",
      "mx-auto",
      "flex-1",
      "flex-col",
      "pt-[calc(--spacing(12)+env(safe-area-inset-top,0px))]",
      "pb-[calc(--spacing(12)+env(safe-area-inset-bottom,0px))]",
      "pl-[calc(--spacing(7)+env(safe-area-inset-left,0px))]",
      "pr-[calc(--spacing(7)+env(safe-area-inset-right,0px))]",
    ])
      expect(main).toContain(c);
    expect(main).not.toContain("justify-center");
    expect(main).not.toContain("max-w-sm");
    expect(col).toContain('SCREEN_BODY = "flex w-full flex-1 flex-col items-center gap-6"');
  });

  it("every page uses the column", () => {
    for (const f of ["src/app/page.tsx", "src/app/s/[code]/page.tsx", "src/app/f/[code]/page.tsx", ...PAGES.map((p) => p.file)]) {
      const s = read(f);
      expect(s, f).toContain(MAIN);
      expect(s, f).toContain(BODY);
    }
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
      expect(readFileSync(f, "utf8"), f).not.toMatch(/AppShell|AppNav|AppTopNav|BottomNav|TopNav/);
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
