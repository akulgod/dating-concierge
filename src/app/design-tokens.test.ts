import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Theme = "light" | "dark";
type Decls = Map<string, string>;

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** Returns the body of the first block whose header matches, plus the rest. */
function findBlocks(css: string, header: RegExp): string[] {
  const out: string[] = [];
  const re = new RegExp(header.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) {
    const start = m.index + m[0].length;
    let depth = 1;
    let i = start;
    while (i < css.length && depth > 0) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") depth--;
      i++;
    }
    out.push(css.slice(start, i - 1));
  }
  return out;
}

function parseDecls(body: string, into: Decls) {
  const re = /(--[\w*-]+)\s*:\s*([^;]+);/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    if (m[1].includes("*")) continue;
    into.set(m[1], norm(m[2]));
  }
}

function readScopes(rawCss: string): { light: Decls; dark: Decls } {
  const css = stripComments(rawCss);
  const light: Decls = new Map();
  const dark: Decls = new Map();

  for (const body of findBlocks(css, /@theme\s+static\s*\{/)) parseDecls(body, light);

  // First top-level :root, not inside @media: remove @media blocks first.
  const media = findBlocks(css, /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{/);
  let withoutMedia = css;
  for (const body of media) withoutMedia = withoutMedia.replace(body, "");
  const roots = findBlocks(withoutMedia, /(?:^|[}\s])(?::root)\s*\{/);
  if (roots[0] !== undefined) parseDecls(roots[0], light);

  for (const body of media) {
    for (const root of findBlocks(body, /:root\s*\{/)) parseDecls(root, dark);
  }
  return { light, dark };
}

function resolveVars(value: string, scope: Map<string, string>): string {
  let v = value;
  for (let i = 0; i < 10; i++) {
    const next = v.replace(/var\(\s*(--[\w-]+)\s*\)/g, (whole, name: string) =>
      scope.has(name) ? (scope.get(name) as string) : whole,
    );
    if (next === v) break;
    v = next;
  }
  return v;
}

type TokenValue = string | { light: string; dark: string };
type Token = { name: string; value: TokenValue };

function themeValue(v: TokenValue, theme: Theme): string {
  return typeof v === "string" ? v : v[theme];
}

function resolveAlias(
  value: string,
  colours: Map<string, TokenValue>,
  theme: Theme,
  depth = 0,
): string {
  const m = /^\{([\w-]+)\}$/.exec(value.trim());
  if (!m || depth > 10) return value;
  const target = colours.get(m[1]);
  if (target === undefined) return value;
  return resolveAlias(themeValue(target, theme), colours, theme, depth + 1);
}

function checkTokenParity(tokens: unknown, css: string): string[] {
  const t = tokens as {
    color: { tokens: Token[] };
    shadow: { tokens: Token[] };
  };
  const { light, dark } = readScopes(css);
  const effective = (theme: Theme): Decls =>
    theme === "light" ? light : new Map([...light, ...dark]);

  const colours = new Map(t.color.tokens.map((x) => [x.name, x.value]));
  const problems: string[] = [];

  const check = (label: string, cssName: string, expected: string, theme: Theme) => {
    const scope = effective(theme);
    const raw = scope.get(cssName);
    const got = raw === undefined ? "<missing>" : resolveVars(raw, scope);
    const exp = norm(expected);
    if (got !== exp) problems.push(`${label} (${theme}): expected ${exp}, got ${got}`);
  };

  for (const theme of ["light", "dark"] as const) {
    for (const tok of t.color.tokens) {
      const exp = resolveAlias(themeValue(tok.value, theme), colours, theme);
      check(tok.name, `--color-${tok.name}`, exp, theme);
    }
    for (const tok of t.shadow.tokens) {
      check(tok.name, `--${tok.name}`, themeValue(tok.value, theme), theme);
    }
  }
  return problems;
}

const tokensUrl = new URL(
  "../../.claude/features/design-system/reference/tokens.json",
  import.meta.url,
);
const cssUrl = new URL("./globals.css", import.meta.url);
const realTokens = JSON.parse(readFileSync(tokensUrl, "utf8"));
const realCss = readFileSync(cssUrl, "utf8");

const fixtureTokens = {
  color: {
    tokens: [
      { name: "surface", value: { light: "#fff", dark: "#000" } },
      { name: "like", value: "oklch(1 2 3)" },
    ],
  },
  shadow: { tokens: [] },
};

function staleTokens(tokens: unknown, css: string): string[] {
  const t = tokens as { color: { tokens: Token[] }; shadow: { tokens: Token[] } };
  const known = new Set([
    ...t.color.tokens.map((x) => `--color-${x.name}`),
    ...t.shadow.tokens.map((x) => `--${x.name}`),
  ]);
  const { light, dark } = readScopes(css);
  const names = new Set([...light.keys(), ...dark.keys()]);
  return [...names].filter((n) => /^--(?:color|shadow)-/.test(n) && !known.has(n));
}

describe("design tokens", () => {
  it("every colour and shadow token matches tokens.json in light and dark", () => {
    expect(checkTokenParity(realTokens, realCss)).toEqual([]);
    expect(realTokens.color.tokens.length + realTokens.shadow.tokens.length).toBe(36);
  });

  it("a token missing from the CSS fails", () => {
    const css =
      "@theme static { --color-surface: #fff; } @media (prefers-color-scheme: dark) { :root { --color-surface: #000; } }";
    const result = checkTokenParity(fixtureTokens, css);
    expect(result.some((m) => m.startsWith("like (light)"))).toBe(true);
    expect(result.some((m) => m.startsWith("like (dark)"))).toBe(true);
  });

  it("a wrong dark value fails", () => {
    const css =
      "@theme static { --color-surface: #fff; --color-like: oklch(1 2 3); } @media (prefers-color-scheme: dark) { :root { --color-surface: #111; } }";
    const result = checkTokenParity(fixtureTokens, css);
    expect(result).toHaveLength(1);
    expect(result[0].startsWith("surface (dark)")).toBe(true);
  });

  it("aliases resolve on both sides", () => {
    const tokens = {
      color: {
        tokens: [
          { name: "surface", value: { light: "#fff", dark: "#000" } },
          { name: "pass", value: "{surface}" },
        ],
      },
      shadow: { tokens: [] },
    };
    const ok =
      "@theme static { --color-surface: #fff; --color-pass: var(--color-surface); } @media (prefers-color-scheme: dark) { :root { --color-surface: #000; } }";
    expect(checkTokenParity(tokens, ok)).toEqual([]);
    const bad = ok.replace("#000", "#111");
    const result = checkTokenParity(tokens, bad);
    expect(result.some((m) => m.startsWith("surface (dark)"))).toBe(true);
    expect(result.some((m) => m.startsWith("pass (dark)"))).toBe(true);
  });

  it("shadows are read from :root, not only @theme", () => {
    const tokens = {
      color: { tokens: [] },
      shadow: {
        tokens: [
          { name: "shadow-card", value: { light: "0 1px red", dark: "0 2px blue" } },
        ],
      },
    };
    const css =
      ":root { --shadow-card: 0 1px red; } @media (prefers-color-scheme: dark) { :root { --shadow-card: 0 2px blue; } }";
    expect(checkTokenParity(tokens, css)).toEqual([]);
  });

  it("no stale colour or shadow tokens", () => {
    expect(staleTokens(realTokens, realCss)).toEqual([]);
    const fixture = "@theme static { --color-brand-old: red; --color-surface: #fff; }";
    expect(staleTokens(fixtureTokens, fixture)).toEqual(["--color-brand-old"]);
  });

  it("type styles", () => {
    const { light } = readScopes(realCss);
    type Style = {
      name: string;
      fontSize: string;
      lineHeight: string;
      fontWeight: number;
      letterSpacing?: string;
    };
    const styles: Style[] = realTokens.type.groups.flatMap(
      (g: { styles: Style[] }) => g.styles,
    );
    expect(styles).toHaveLength(9);
    for (const s of styles) {
      expect(light.get(`--text-${s.name}`), s.name).toBe(norm(s.fontSize));
      expect(light.get(`--text-${s.name}--line-height`), s.name).toBe(norm(s.lineHeight));
      expect(light.get(`--text-${s.name}--font-weight`), s.name).toBe(String(s.fontWeight));
      if (s.letterSpacing) {
        expect(light.get(`--text-${s.name}--letter-spacing`), s.name).toBe(
          norm(s.letterSpacing),
        );
      }
    }
    expect(light.get("--text-title--font-weight")).toBe("750");
    expect(light.get("--text-button")).toBe("18px");
  });

  it("radii", () => {
    const { light, dark } = readScopes(realCss);
    const radii = realTokens.radius.tokens as { name: string; value: string }[];
    expect(radii).toHaveLength(4);
    for (const r of radii) expect(light.get(`--${r.name}`), r.name).toBe(norm(r.value));
    expect(light.has("--radius-sm")).toBe(false);
    expect(dark.has("--radius-sm")).toBe(false);
  });

  it("spacing steps", () => {
    const spacing = realTokens.spacing.tokens as { name: string; value: string }[];
    expect(spacing).toHaveLength(11);
    for (const s of spacing) {
      const n = Number(s.name.replace("space-", ""));
      expect(s.value, s.name).toBe(`${n * 4}px`);
    }
    expect(realCss).not.toMatch(/--spacing\s*:/);
    expect(realCss).not.toMatch(/--space-/);
  });

  it("the desktop breakpoint", () => {
    const tokens = realTokens.breakpoint.tokens as { name: string; value: string }[];
    expect(tokens).toHaveLength(1);
    expect(tokens[0].name).toBe("breakpoint-desktop");
    expect(tokens[0].value).toBe("1024px");
    expect(readScopes(realCss).light.get("--breakpoint-desktop")).toBe("1024px");
    const theme = findBlocks(realCss, /@theme\s+static\s*\{/).join("\n");
    expect(theme).toContain("--breakpoint-desktop: 1024px");
    expect(theme).not.toContain("--breakpoint-*: initial");
  });

  it("sizes, blur, durations and easings", () => {
    const { light } = readScopes(realCss);
    type Simple = { name: string; value: string };
    const sizes = realTokens.size.tokens as Simple[];
    expect(sizes).toHaveLength(6);
    for (const s of sizes) expect(light.get(`--${s.name}`), s.name).toBe(norm(s.value));
    const blur = realTokens.blur.tokens as Simple[];
    expect(blur).toHaveLength(1);
    expect(light.get("--blur-glass")).toBe("20px");
    const durations = realTokens.duration.tokens as Simple[];
    expect(durations).toHaveLength(6);
    for (const d of durations) expect(light.get(`--${d.name}`), d.name).toBe(norm(d.value));
    const easings = realTokens.easing.tokens as Simple[];
    expect(easings.map((e) => e.name)).toEqual(["ease-out", "ease-spring", "ease-in-out"]);
    for (const e of easings) expect(light.get(`--${e.name}`), e.name).toBe(norm(e.value));
  });

  it("hero clamp", () => {
    const blocks = findBlocks(stripComments(realCss), /@utility\s+type-hero\s*\{/);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toContain("font-size: clamp(36px, 11vw, 48px)");
    expect(blocks[0]).toContain("line-height: 1.05");
  });

  it("font stack", () => {
    expect(readScopes(realCss).light.get("--font-sans")).toBe(
      "var(--font-figtree), ui-rounded, system-ui, sans-serif",
    );
  });

  it("layout loads variable Figtree", () => {
    const layout = readFileSync(new URL("./layout.tsx", import.meta.url), "utf8");
    expect(layout).toContain('import { Figtree } from "next/font/google"');
    expect(layout).toContain('variable: "--font-figtree"');
    for (const bad of ["weight:", "axes", "opsz", "Brico" + "lage"]) {
      expect(layout, bad).not.toContain(bad);
    }
  });

  it("no old display font in src", () => {
    const needle = "Brico" + "lage";
    const srcDir = new URL("../", import.meta.url);
    const hits = readdirSync(srcDir, { recursive: true, encoding: "utf8" })
      .filter((p) => /\.(ts|tsx|css)$/.test(p) && !p.endsWith(".test.ts"))
      .filter((p) => readFileSync(new URL(p, srcDir), "utf8").includes(needle));
    expect(hits).toEqual([]);
  });

  it("Tide easings and default transitions", () => {
    const theme = findBlocks(stripComments(realCss), /@theme\s+static\s*\{/).join("\n");
    for (const s of [
      "--ease-*: initial",
      "--blur-*: initial",
      "--animate-*: initial",
      "--default-transition-duration: var(--dur-instant)",
      "--default-transition-timing-function: var(--ease-out)",
    ]) {
      expect(theme, s).toContain(s);
    }
  });

  it("custom variants", () => {
    expect(realCss).toContain(
      "@custom-variant reduce-transparency (@media (prefers-reduced-transparency: reduce));",
    );
    expect(realCss).toContain("@custom-variant tall (@media (min-height: 800px));");
  });

  it("html follows the system theme", () => {
    expect(realCss).toContain("color-scheme: light dark;");
    expect(realCss).toContain("background-color: var(--color-surface);");
    expect(realCss).not.toContain("font-family: Arial");
    expect(realCss).toContain("text-wrap: balance;");
  });
});
