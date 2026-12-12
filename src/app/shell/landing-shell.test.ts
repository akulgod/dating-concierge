import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const page = read("src/app/page.tsx");
const shell = read("src/app/shell/landing-shell.tsx");
const flow = read("src/app/setup/setup-flow.tsx");

describe("landing shell", () => {
  it("landing renders the nav and keeps the hero", () => {
    for (const n of [
      '<LandingShell top={<AppTopNav current="/" />} nav={<AppNav current="/" />}>',
      "</LandingShell>",
      '<SetupLauncher label="Start" variant="primary" after={<MyPlansLink />}>',
      'mark="landing"',
      "title=\"Can't decide what to do?\"",
      'subtitle="Swipe it out."',
      '<main className={SCREEN_MAIN}>',
    ])
      expect(page).toContain(n);
    expect(page).not.toContain("emoji=");
    expect(page.indexOf("<LandingShell")).toBeLessThan(page.indexOf("<main"));
    expect(page.indexOf("</main>")).toBeLessThan(page.indexOf("</LandingShell>"));
  });

  it("the My Plans link sits below Start", () => {
    expect(page).toContain('<SetupLauncher label="Start" variant="primary" after={<MyPlansLink />}>');
    expect(flow).toMatch(/<\/Button>\s*\{after\}\s*<\/ScreenActions>/);
    expect(flow).toMatch(/<ScreenActions>\s*\{before\}\s*<Button/);
  });

  it("the link is plain, static and never prefetched", () => {
    const link = read("src/app/shell/my-plans-link.tsx");
    for (const n of ["href={PLANS_PATH}", "prefetch={false}", ">My Plans<", "min-h-12"]) expect(link).toContain(n);
    for (const n of ['"use client"', "cookies(", "headers(", "@/lib/auth", "onClick"]) expect(link).not.toContain(n);
    expect(link).not.toMatch(/\buse[A-Z]/);
  });

  it("no separate Account link", () => {
    for (const n of ["Account", "href=", "<Link", "next/link"]) expect(page).not.toContain(n);
  });

  it("the landing stays a static server page", () => {
    expect(page).not.toMatch(/^\s*["']use client["']/);
    for (const n of ["next/headers", "cookies(", "headers(", "@/lib/auth"]) expect(page).not.toContain(n);
  });

  it("Start hides the nav", () => {
    for (const n of ["{setupOpen ? null : nav}", "{setupOpen ? null : top}", "useState(false)", "setSetupOpen(true)"])
      expect(shell).toContain(n);
    const body = shell.slice(shell.indexOf("function Shell"));
    expect(body.indexOf("{setupOpen ? null : top}")).toBeLessThan(body.indexOf("{children}"));
    expect(body.indexOf("{children}")).toBeLessThan(body.indexOf("{setupOpen ? null : nav}"));
    expect(flow).toContain("const opened = useSetupOpened();");
    expect(flow).toMatch(/onClick=\{\(\) => \{\s*setOpen\(true\);\s*opened\(\);\s*\}\}/);
  });

  it("the landing resets when hidden", () => {
    expect(shell).toContain("useLayoutEffect(() => () => setGeneration((g) => g + 1), [])");
    expect(shell).toContain("<Shell key={generation}");
  });

  it("SetupLauncher is a no-op without the landing shell", () => {
    expect(shell).toContain("createContext<(() => void) | null>(null)");
    expect(shell).toContain("?? noop");
    for (const f of ["src/app/s/[code]/views/results.tsx", "src/app/s/[code]/views/dead-end.tsx"]) {
      const t = read(f);
      expect(t).not.toContain("LandingShell");
      expect(t).not.toContain("landing-shell");
    }
  });

  it("the landing shell reads nothing and sends nothing", () => {
    expect(shell.startsWith('"use client"')).toBe(true);
    for (const n of [
      "@/lib/auth", "@supabase", "@/lib/db", "next/headers", "cookies(", "fetch(", '"use server"', "localStorage",
      "sessionStorage", "document.", "history.", "location.", "logEvent", "console.", "@vercel/analytics", "track(",
      "useRouter", "usePathname", "useSearchParams", "router.",
    ])
      expect(shell).not.toContain(n);
    expect(shell.toLowerCase()).not.toContain("account");
  });

  it("the shell column is shared", () => {
    expect(shell).toContain("className={SHELL_COLUMN}");
    expect(shell).toContain('from "./column"');
  });

  it("the shell can show the nav again", () => {
    for (const n of [
      "export function useSetupClosed()",
      "useCallback(() => setSetupOpen(false), [])",
      "<SetupClosedContext value={closed}>",
      "export const SetupShell = LandingShell;",
    ])
      expect(shell).toContain(n);
  });
});
