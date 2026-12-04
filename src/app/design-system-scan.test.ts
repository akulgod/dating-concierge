import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const PALETTE =
  /(?<![\w-])(?:bg|text|border|ring-offset|ring|from|via|to|fill|stroke|outline|shadow|divide|placeholder|caret|accent|decoration)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d{2,3}(?![\w-])/;
const WHITE_BLACK =
  /(?<![\w-])(?:bg|text|border|ring|from|via|to|fill|stroke|outline|divide|placeholder|caret|decoration)-(?:white|black)(?![\w-])/;
const LEGACY =
  /foreground\/|(?<![\w-])(?:bg|text|border|ring|from|to)-(?:background|foreground)(?![\w-])/;
const FADED_TEXT = /(?<![\w-])text-[a-z][\w-]*\/\d+/;
const DARK_VARIANT = /(?<![\w-])dark:/;
const HEX = /(?<![&\w])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w])/i;
const COLOR_FN = /\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color-mix)\(/i;
const TOKEN_MIX =
  /color-mix\(in (?:oklch|oklab|srgb), var\(--color-[\w-]+\)(?: \d+%)?, var\(--color-[\w-]+\)(?: \d+%)?\)/g;
const TOKEN_DEF_LINE = /^\s*--(?:color|shadow)-[\w-]+\s*:/;
const FONTS = /Arial|Geist|fonts\.googleapis\.com|fonts\.gstatic\.com/;
const BUNDLE = /bundle\.(?:css|js)\b|reference\/components|(?<![\w-])sio-/;
const DEFAULT_SCALE =
  /(?<![\w-])(?:rounded-(?:xs|lg|xl|2xl|3xl|4xl|full)|shadow-(?:2xs|xs|sm|md|lg|xl|2xl))(?![\w-])/;

const appDir = new URL("./", import.meta.url);
const srcDir = new URL("../", import.meta.url);

function list(dir: URL): { rel: string; text: string }[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((p) => /\.(ts|tsx|css)$/.test(p) && !p.endsWith(".test.ts"))
    .sort()
    .map((rel) => ({ rel, text: readFileSync(new URL(rel, dir), "utf8") }));
}

const appFiles = list(appDir);
const srcFiles = list(srcDir);

function findings(
  files: { rel: string; text: string }[],
  re: RegExp,
  opts: {
    skipLine?: (line: string, rel: string) => boolean;
    transform?: (line: string) => string;
  } = {},
): string[] {
  const out: string[] = [];
  for (const f of files) {
    f.text.split("\n").forEach((line, i) => {
      if (opts.skipLine?.(line, f.rel)) return;
      const m = new RegExp(re.source, re.flags).exec(opts.transform ? opts.transform(line) : line);
      if (m) out.push(`${f.rel}:${i + 1}: ${m[0]}`);
    });
  }
  return out;
}

describe("design-system source scan", () => {
  it("scan finds the app's files", () => {
    expect(appFiles.length).toBeGreaterThan(15);
    const paths = appFiles.map((f) => f.rel);
    expect(paths.some((p) => p.endsWith("views/swipe-deck.tsx"))).toBe(true);
    expect(paths.some((p) => p.endsWith("globals.css"))).toBe(true);
    expect(paths.filter((p) => p.endsWith(".test.ts"))).toEqual([]);
  });

  it("scan patterns catch known bad samples and skip lookalikes", () => {
    const yes: [RegExp, string][] = [
      [PALETTE, "bg-pink-500"],
      [PALETTE, "focus-visible:ring-pink-500"],
      [PALETTE, "from-orange-400"],
      [WHITE_BLACK, "text-white"],
      [LEGACY, "bg-foreground/5"],
      [FADED_TEXT, "text-ink/70"],
      [DARK_VARIANT, "dark:bg-surface"],
      [HEX, "color: #fffaf7"],
      [COLOR_FN, "rgba(0, 0, 0, 0.5)"],
      [FONTS, "font-family: Arial"],
      [BUNDLE, 'import "./bundle.css"'],
      [BUNDLE, 'className="sio-btn"'],
      [DEFAULT_SCALE, "rounded-2xl"],
      [DEFAULT_SCALE, "shadow-lg"],
    ];
    for (const [re, s] of yes) expect(s, String(re)).toMatch(re);

    const no: [RegExp, string][] = [
      [PALETTE, "centered-500"],
      [PALETTE, "bg-surface-raised"],
      [PALETTE, "text-ink-muted"],
      [PALETTE, "from-cat-food-from"],
      [WHITE_BLACK, "centered-500"],
      [WHITE_BLACK, "bg-surface-raised"],
      [WHITE_BLACK, "text-ink-muted"],
      [WHITE_BLACK, "from-cat-food-from"],
      [FADED_TEXT, "centered-500"],
      [FADED_TEXT, "bg-surface-raised"],
      [FADED_TEXT, "text-ink-muted"],
      [FADED_TEXT, "from-cat-food-from"],
      [HEX, "&#8217;"],
      [BUNDLE, "session-view"],
      [DEFAULT_SCALE, "ui-rounded"],
      [DEFAULT_SCALE, "rounded-card"],
      [DEFAULT_SCALE, "rounded-pill"],
      [DEFAULT_SCALE, "shadow-(--shadow-card)"],
    ];
    for (const [re, s] of no) expect(s, String(re)).not.toMatch(re);

    expect("  --color-surface: #fffaf7;").toMatch(TOKEN_DEF_LINE);
    expect("  --shadow-card: 0 1px rgba(0,0,0,.1);").toMatch(TOKEN_DEF_LINE);
    expect("  background-color: #fff;").not.toMatch(TOKEN_DEF_LINE);
  });

  it("a colour mix of tokens is allowed, any other mix is still flagged", () => {
    const strip = (s: string) => s.replace(TOKEN_MIX, "");
    const ok = "color-mix(in oklch, var(--color-cat-food-from) 55%, var(--color-cat-food-to))";
    expect(strip(ok)).not.toMatch(COLOR_FN);
    for (const bad of [
      "color-mix(in oklch, var(--color-brand) 50%, white)",
      "color-mix(in oklch, #fff 50%, var(--color-brand))",
      "color-mix(in oklch, var(--art-from) 55%, var(--color-cat-food-to))",
    ]) {
      expect(strip(bad), bad).toMatch(COLOR_FN);
    }
  });

  it("AT2: no named-palette colours in src/app", () => {
    expect(findings(appFiles, PALETTE)).toEqual([]);
  });

  it("AT2: no white, black or legacy foreground/background classes", () => {
    expect(findings(appFiles, WHITE_BLACK)).toEqual([]);
    expect(findings(appFiles, LEGACY)).toEqual([]);
  });

  it("R2: no text faded with opacity, no dark: variants", () => {
    expect(findings(appFiles, FADED_TEXT)).toEqual([]);
    expect(findings(appFiles, DARK_VARIANT)).toEqual([]);
  });

  it("AT2: no colour literals outside token definitions", () => {
    const skipLine = (line: string, rel: string) =>
      rel.endsWith(".css") && TOKEN_DEF_LINE.test(line);
    const transform = (line: string) => line.replace(TOKEN_MIX, "");
    expect(findings(appFiles, HEX, { skipLine, transform })).toEqual([]);
    expect(findings(appFiles, COLOR_FN, { skipLine, transform })).toEqual([]);
  });

  it("AT2/R5: no Arial, Geist or Google Fonts hosts", () => {
    expect(findings(appFiles, FONTS)).toEqual([]);
  });

  it("AT3: nothing in src/ uses the reference bundle", () => {
    expect(findings(srcFiles, BUNDLE)).toEqual([]);
  });

  it("R2: no default radius or shadow scale", () => {
    expect(findings(appFiles, DEFAULT_SCALE)).toEqual([]);
  });
});
