import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const NAV_FILES = [
  "src/lib/core/nav.ts",
  "src/app/shell/column.ts",
  "src/app/shell/bottom-nav.tsx",
  "src/app/shell/app-nav.tsx",
  "src/app/shell/top-nav.tsx",
];
const NAV = "src/app/shell/bottom-nav.tsx";
const APP = "src/app/shell/app-nav.tsx";

describe("bottom nav source", () => {
  it("the nav reads nothing and sends nothing", () => {
    const banned = [
      "@/lib/auth", "@supabase", "@/lib/db", "next/headers", "cookies(", "headers(", "fetch(",
      '"use server"', "useActionState", "startTransition", "localStorage", "sessionStorage",
      "document.", "window.", "history.", "location.", "logEvent", "console.",
      "@vercel/analytics", "track(", "usePathname", "useSearchParams", "useRouter", "<form",
    ];
    for (const f of NAV_FILES) {
      const text = read(f);
      for (const b of banned) expect(text, `${f} contains ${b}`).not.toContain(b);
    }
  });

  it("the nav is a server component with no handlers", () => {
    for (const f of [NAV, APP]) {
      const text = read(f);
      expect(text).not.toMatch(/^\s*["']use client["']/m);
      expect(text).not.toMatch(/\son[A-Z][A-Za-z]*=\{/);
      expect(text).not.toMatch(/\buse[A-Z]\w*\(/);
    }
  });

  it("plain links, never prefetched", () => {
    const text = read(NAV);
    expect(text).toContain('from "next/link"');
    expect(text.split("<Link").length - 1).toBe(1);
    expect(text).toContain("href={item.href}");
    expect(text).toContain("prefetch={false}");
    expect(text).not.toContain("<a ");
    expect(text).not.toContain("href={`");
  });

  it("landmark, list, current page and tap size", () => {
    const text = read(NAV);
    for (const s of [
      "<nav aria-label={label}", "<ul", "<li key={item.href}>",
      'aria-current={item.current ? "page" : undefined}', 'aria-hidden="true"',
      'focusable="false"', "min-h-[54px]", "min-w-12",
    ]) expect(text).toContain(s);
    for (const s of ["outline-none", "focus:", "focus-visible:"]) expect(text).not.toContain(s);
    const app = read(APP);
    expect(app).toContain('label="Main"');
    expect(app).toContain("items={NAV_ITEMS}");
  });

  it("sticky, safe-area aware, full-height column", () => {
    const text = read(NAV);
    for (const s of [
      "sticky", "bottom-0", "env(safe-area-inset-bottom", "px-3",
      "pb-[calc(--spacing(3)+env(safe-area-inset-bottom,0px))]",
    ]) expect(text).toContain(s);
    expect(text).not.toMatch(/(?<![\w-])fixed(?![\w-])/);
    const col = read("src/app/shell/column.ts");
    expect(col).toContain("min-h-dvh");
    expect(col).toContain("flex-col");
    const app = read(APP);
    expect(app).toContain("className={SHELL_COLUMN}");
    expect(app).toContain("<AppNav current={current} />");
    expect(app).toContain("<AppTopNav current={current} />");
    const body = app.slice(app.indexOf("function AppShell"));
    expect(body.indexOf("<AppTopNav current={current} />")).toBeGreaterThan(-1);
    expect(body.indexOf("<AppTopNav current={current} />")).toBeLessThan(body.indexOf("{children}"));
    expect(body.indexOf("{children}")).toBeLessThan(body.indexOf("<AppNav current={current} />"));
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain('viewportFit: "cover"');
    expect(layout).toContain('colorScheme: "light dark"');
  });

  it("labels are never truncated, hyphenation has a language", () => {
    const text = read(NAV);
    expect(text).toContain("text-caption");
    expect(text).toContain("hyphens-auto");
    for (const s of ["truncate", "whitespace-nowrap", "line-clamp", "overflow-hidden"])
      expect(text).not.toContain(s);
    expect(read("src/app/layout.tsx")).toContain('<html lang="en"');
  });

  it("never the brand, gradient or focus colours", () => {
    const text = read(NAV);
    expect(text).not.toMatch(
      /(?<![\w-])(?:text|bg|from|to|via|fill|stroke|border|ring|outline)-(?:brand|brand-end|focus|on-brand)(?![\w-])/,
    );
    expect(text).not.toContain("bg-linear");
    expect(text.match(/shadow-[^\s"`]*/g)).toEqual(["shadow-(--shadow-float)"]);
    for (const s of ["bg-glass", "bg-surface-sunken", "text-ink-muted", "text-ink"]) expect(text).toContain(s);
    expect(text).not.toContain("border-line");
    expect(text).not.toContain("border-t");
  });

  it("a floating glass capsule", () => {
    const text = read(NAV);
    for (const s of [
      "rounded-pill bg-glass p-2 shadow-(--shadow-float) backdrop-blur-glass backdrop-saturate-160",
      "reduce-transparency:bg-surface-raised", "reduce-transparency:backdrop-filter-none",
      "max-w-(--size-column)",
    ]) expect(text).toContain(s);
    expect(text).not.toContain("max-w-sm");
  });

  it("the icon pill presses on the spring", () => {
    const text = read(NAV);
    for (const s of ["group-active:scale-94", "duration-(--dur-press) ease-spring", "motion-reduce:group-active:scale-100"])
      expect(text).toContain(s);
    expect(text).not.toMatch(/duration-\d/);
  });

  it("no className prop and no own copy", () => {
    const text = read(NAV);
    const props = text.slice(text.indexOf("export function BottomNav"), text.indexOf("return ("));
    expect(props).not.toMatch(/className\??\s*:/);
    for (const s of ['"Plans"', '"Friends"', '"Interests"', '"Account"', '"Main"']) expect(text).not.toContain(s);
  });

  it("four equal tabs", () => {
    const text = read(NAV);
    expect(text).toContain("grid-cols-4");
    expect(text).not.toContain("grid-cols-3");
  });

  it("icons follow the snapshot", () => {
    const text = read(NAV);
    for (const s of [
      "M2 20.5c.5-3.4 3-5.5 6.5-5.5s6 2.1 6.5 5.5z",
      "M16 13.2c.5-.1 1-.2 1.5-.2 2.5 0 4.2 1.9 4.5 5h-3.6c-.4-1.9-1.2-3.5-2.4-4.8z",
      "M12 3c.6 4.9 4.1 8.4 9 9-4.9.6-8.4 4.1-9 9-.6-4.9-4.1-8.4-9-9 4.9-.6 8.4-4.1 9-9z",
      "M4.5 20.5c.6-3.9 3.6-6.5 7.5-6.5s6.9 2.6 7.5 6.5z",
      "fill-surface-sunken", "strokeWidth={2}", 'stroke="currentColor"',
    ]) expect(text).toContain(s);
  });

  it("one nav form per width", () => {
    expect(read(NAV)).toContain("desktop:hidden");
    const top = read("src/app/shell/top-nav.tsx");
    expect(top).toContain("hidden");
    expect(top).toContain("desktop:block");
    const app = read(APP);
    expect(app.split('label="Main"').length - 1).toBe(2);
    expect(app).toContain("home={NAV_HOME}");
  });

  it("session screens, the friend link page, the setup and the root layout never render either nav", () => {
    const files: string[] = [];
    for (const d of ["src/app/s", "src/app/f", "src/app/setup"]) {
      for (const f of readdirSync(join(process.cwd(), d), { recursive: true }) as string[]) {
        if (/\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && statSync(join(process.cwd(), d, f)).isFile())
          files.push(join(d, f));
      }
    }
    files.push("src/app/layout.tsx");
    expect(files.length).toBeGreaterThan(20);
    for (const f of files) {
      const text = read(f);
      for (const n of ["AppNav", "BottomNav", "AppShell", "LandingShell", "shell/app-nav", "shell/bottom-nav", "TopNav", "AppTopNav", "shell/top-nav"])
        expect(text, `${f} names ${n}`).not.toContain(n);
    }
  });
});

describe("top nav source", () => {
  const TOP = read("src/app/shell/top-nav.tsx");
  const count = (text: string, s: string) => text.split(s).length - 1;

  it("a server component with no handlers", () => {
    expect(TOP).not.toMatch(/^\s*["']use client["']/m);
    expect(TOP).not.toMatch(/\son[A-Z][A-Za-z]*=\{/);
    expect(TOP).not.toMatch(/\buse[A-Z]\w*\(/);
  });

  it("plain links, never prefetched", () => {
    expect(count(TOP, "<Link")).toBe(2);
    expect(count(TOP, "prefetch={false}")).toBe(2);
    expect(TOP).toContain("href={home.href}");
    expect(TOP).toContain("href={item.href}");
    expect(TOP).not.toContain("<a ");
    expect(TOP).not.toContain("href={`");
    expect(TOP).not.toMatch(/href=\{?["'][^"']*\?/);
  });

  it("landmark, current page, tap size", () => {
    for (const s of [
      "<nav aria-label={label}", "<ul", "<li key={item.href}>",
      'aria-current={item.current ? "page" : undefined}',
    ]) expect(TOP).toContain(s);
    expect(count(TOP, "aria-current")).toBe(1);
    expect(count(TOP, "min-h-(--size-tap)")).toBe(2);
    for (const s of ["outline-none", "focus:", "focus-visible:"]) expect(TOP).not.toContain(s);
  });

  it("desktop only, sticky at the top", () => {
    for (const s of [
      "hidden", "desktop:block", "sticky", "top-0",
      "pt-[calc(--spacing(3)+env(safe-area-inset-top,0px))]",
      "pl-[calc(--spacing(7)+env(safe-area-inset-left,0px))]",
      "pr-[calc(--spacing(7)+env(safe-area-inset-right,0px))]",
      "max-w-(--size-page)", "pointer-events-none", "pointer-events-auto",
    ]) expect(TOP).toContain(s);
    expect(TOP).not.toMatch(/(?<![\w-])fixed(?![\w-])/);
    expect(TOP).not.toContain("bottom-0");
  });

  it("the page's scroll padding clears the bar, so focus never lands underneath it", () => {
    expect(read("src/app/layout.tsx")).toContain(
      "desktop:scroll-pt-[calc(--spacing(16)+--spacing(6)+env(safe-area-inset-top,0px))]",
    );
  });

  it("a glass capsule like the bottom nav", () => {
    for (const s of [
      "rounded-pill bg-glass p-2 shadow-(--shadow-float) backdrop-blur-glass backdrop-saturate-160",
      "reduce-transparency:bg-surface-raised", "reduce-transparency:backdrop-filter-none",
    ]) expect(TOP).toContain(s);
    expect(TOP.match(/shadow-[^\s"`]*/g)).toEqual(["shadow-(--shadow-float)"]);
  });

  it("quiet colours and no mark", () => {
    expect(TOP).not.toMatch(
      /(?<![\w-])(?:text|bg|from|to|via|fill|stroke|border|ring|outline)-(?:brand|brand-end|focus|on-brand)(?![\w-])/,
    );
    for (const s of ["bg-linear", "TideMark", "tide-mark"]) expect(TOP).not.toContain(s);
    for (const s of ["bg-surface-sunken", "text-ink-muted", "text-ink"]) expect(TOP).toContain(s);
    for (const m of TOP.match(/hover:[^\s"`]*/g) ?? []) expect(m).toBe("hover:text-ink");
  });

  it("press on the spring, not under reduced motion", () => {
    for (const s of ["active:scale-94", "motion-reduce:active:scale-100", "duration-(--dur-press) ease-spring"])
      expect(TOP).toContain(s);
    expect(TOP).not.toMatch(/duration-\d/);
  });

  it("labels never truncated", () => {
    for (const s of ["text-caption", "hyphens-auto"]) expect(TOP).toContain(s);
    for (const s of ["truncate", "whitespace-nowrap", "line-clamp", "overflow-hidden"])
      expect(TOP).not.toContain(s);
  });

  it("shares the bottom nav's icons and owns no copy", () => {
    expect(TOP).toContain('import { NavIcon } from "./bottom-nav";');
    expect(TOP).toContain("<NavIcon name={item.icon} filled={item.current} />");
    expect(TOP).not.toContain("<svg");
    for (const s of ['"Plans"', '"Friends"', '"Interests"', '"Account"', '"Main"', "Swipe it out"])
      expect(TOP).not.toContain(s);
    const props = TOP.slice(TOP.indexOf("export function TopNav"), TOP.indexOf("return ("));
    expect(props).not.toMatch(/className\??\s*:/);
  });

  it("nothing interactive but links", () => {
    for (const s of ["<button", "<form", "<input", "<select", "<details"]) expect(TOP).not.toContain(s);
  });
});
