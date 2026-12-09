import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync(new URL("./ui.tsx", import.meta.url), "utf8");

function literal(name: string): string {
  const m = src.match(new RegExp(`const ${name} =\\s*"([^"]*)"`));
  if (!m) throw new Error(`${name} not found`);
  return m[1];
}

const primary = literal("primaryButton");
const secondary = literal("secondaryButton");
const danger = literal("dangerButton");

describe("Tide buttons and header", () => {
  it("primary is solid cobalt with the button shadow", () => {
    for (const c of [
      "bg-brand",
      "text-on-brand",
      "shadow-(--shadow-button)",
      "min-h-(--size-button)",
      "rounded-pill",
      "w-full",
      "text-button",
    ]) {
      expect(primary).toContain(c);
    }
    for (const c of ["bg-linear", "from-", "to-brand-end", "brand-end"]) {
      expect(primary).not.toContain(c);
    }
  });

  it("secondary and danger rings", () => {
    for (const c of ["border-[1.5px]", "border-line-strong", "bg-transparent", "text-ink"]) {
      expect(secondary).toContain(c);
    }
    for (const c of ["border-2", "border-danger", "text-danger"]) {
      expect(danger).toContain(c);
    }
    expect(danger).not.toContain("bg-danger");
    expect(secondary).not.toContain("shadow-");
    expect(danger).not.toContain("shadow-");
  });

  it("every variant presses on the spring and dims when pending", () => {
    for (const s of [primary, secondary, danger]) {
      for (const c of [
        "duration-(--dur-press)",
        "ease-spring",
        "active:scale-96",
        "disabled:scale-100",
        "disabled:opacity-60",
        "motion-reduce:scale-100",
        "motion-reduce:active:scale-100",
      ]) {
        expect(s).toContain(c);
      }
      expect(s).not.toMatch(/duration-\d/);
    }
  });

  it("buttons are never underlined", () => {
    for (const s of [primary, secondary, danger]) expect(s).not.toContain("underline");
  });

  it("ScreenActions sits at the bottom on phones and under the content on desktop", () => {
    const sig = "export function ScreenActions({ children }: { children: ReactNode })";
    expect(src).toContain(sig);
    const cls = '"mt-auto flex w-full flex-col gap-3 pt-2 desktop:mt-0"';
    expect(src).toContain(cls);
    expect(sig).not.toContain("className");
    expect(cls.match(/desktop:[^\s"]+/g)).toEqual(["desktop:mt-0"]);
    expect(cls).not.toMatch(/\b(sm|md|lg):/);
  });

  it("header lead and type", () => {
    for (const c of ["text-5xl leading-none", '"type-hero"', '"text-title"', "text-body text-ink-muted"]) {
      expect(src).toContain(c);
    }
    expect(src).not.toContain("text-7xl");
    const start = src.indexOf("export function ScreenHeader");
    const props = src.slice(start, src.indexOf("}) {", start));
    expect(props).not.toContain("className");
  });
});

describe("Tide mark", () => {
  const mark = readFileSync(new URL("./tide-mark.tsx", import.meta.url), "utf8");

  it("three mark states", () => {
    for (const c of [
      "aria-hidden",
      'export type MarkKind = "landing" | "match" | "still";',
      '"tide-mark mb-2 size-37 motion-safe:animate-morph"',
      '"tide-mark size-22 motion-safe:animate-mark-in"',
      '"tide-mark size-22"',
    ]) {
      expect(mark).toContain(c);
    }
    expect(mark).not.toContain('"use client"');
    expect(mark).not.toMatch(/\buse[A-Z]/);
    expect(mark).not.toMatch(/\son[A-Z]\w*=\{/);
    const still = mark.match(/still: "([^"]*)"/);
    expect(still?.[1]).not.toContain("animate-");
  });

  it("only the match header reveals", () => {
    expect(src).toContain("<TideMark kind={mark} />");
    expect(src).toContain('mark === "match" ? " motion-safe:animate-rise" : ""');
    expect(src.split("animate-").length - 1).toBe(1);
  });
});
