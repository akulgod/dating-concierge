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
const FONTS = /Arial|Geist|Bricolage|fonts\.googleapis\.com|fonts\.gstatic\.com/;
const BUNDLE = /bundle\.(?:css|js)\b|reference\/components|(?<![\w-])(?:sio|td)-[a-z]/;
const DEFAULT_SCALE =
  /(?<![\w-])(?:rounded-(?:sm|xs|lg|xl|2xl|3xl|4xl|full)|shadow-(?:2xs|xs|sm|md|lg|xl|2xl))(?![\w-])/;
const DEFAULT_BLUR =
  /(?<![\w-])(?:backdrop-)?blur-(?:none|xs|sm|md|lg|xl|2xl|3xl)(?![\w-])/;
const DURATION_NUM = /(?<![\w-])duration-\d/;
const DURATION_ARB = /duration-\[[^\]]*\]/;
const MS_LITERAL = /\d+(?:\.\d+)?m?s(?![\w-])/;
const SPACING =
  /(?<![\w-])-?(?:m|mx|my|mt|mr|mb|ml|ms|me|p|px|py|pt|pr|pb|pl|ps|pe|gap|gap-x|gap-y|space-x|space-y|inset|inset-x|inset-y|top|right|bottom|left|start|end)-(\d+(?:\.\d+)?|\[[^\]\s]+\])(?![\w.-])/g;
const ON_SCALE = new Set(["0", "1", "2", "3", "4", "5", "6", "7", "8", "10", "12", "16"]);
const SAFE_CALC =
  /^\[calc\(--spacing\((\d+)\)\+env\(safe-area-inset-(?:top|right|bottom|left),0px\)\)\]$/;
const PRESS_SCALE = /(?<![\w-])((?:group-)?active):scale-(?!100(?![\w-]))\d+(?![\w-])/g;

const BRAND_UTILITY =
  /(?<![\w-])(?:text|border|ring|inset-ring|outline|from|via|to|fill|stroke|decoration|shadow|caret|accent)-brand(?:-end)?(?![\w-])/;
const COBALT_FILL = /(?<![\w-])bg-brand(?![\w-])/;
const CORAL = /brand-end/;
const GRADIENT = /(?<![\w-])bg-(?:linear|radial|conic)(?![\w])/;
const MARK = /(?<![\w/-])tide-mark(?![\w-])/;
const GLASS = /(?<![\w-])(?:bg-glass|backdrop-blur-glass)(?![\w-])|--shadow-float/;
const BUTTON_SHADOW = /--shadow-button/;
const CARD_SHADOW = /--shadow-card/;
const OTHER_SHADOW = /(?<![\w-])shadow-(?!\(--shadow-(?:card|float|button)\))/;
const LIKE_PASS =
  /(?<![\w-])(?:text|bg|border|ring|inset-ring|fill|stroke|outline|decoration)-(?:like|pass)(?![\w-])/;
const DANGER_FILL = /(?<![\w-])bg-danger(?![\w-])/;
const ATTRIBUTION = /(?<![\w-])(?:text|bg|border|fill)-attribution(?![\w-])/;
const GOOGLE_COLOUR = /(?<![\w-])(?:bg|text|border|ring|fill|stroke|outline)-google-/;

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
const codeFiles = appFiles.filter((f) => /\.tsx?$/.test(f.rel));

const SWIPE_DECK = "s/[code]/views/swipe-deck.tsx";
const REDUCED_MOTION_FADE = "motion-reduce:duration-[200ms]";
const SPACING_EXEMPT = [
  "s/[code]/views/google-maps-attribution.tsx",
  "account/views/google-button.tsx",
];

function offScale(s: string): string[] {
  const bad: string[] = [];
  for (const m of s.matchAll(SPACING)) {
    const v = m[1];
    const safe = SAFE_CALC.exec(v);
    if (ON_SCALE.has(v) || (safe && ON_SCALE.has(safe[1]))) continue;
    bad.push(m[0]);
  }
  return bad;
}

function onlyIn(re: RegExp, allowed: string[]): string[] {
  return findings(
    codeFiles.filter((f) => !allowed.includes(f.rel)),
    re,
  );
}

function occurrences(rel: string, re: RegExp): number {
  const text = codeFiles.find((f) => f.rel === rel)?.text ?? "";
  return text.match(new RegExp(re.source, "g"))?.length ?? 0;
}

function cssWithoutMarkAndColours(css: string): string {
  const start = css.indexOf("@utility tide-mark");
  let out = css;
  if (start >= 0) {
    let depth = 0;
    let end = css.indexOf("{", start);
    for (let i = end; i < css.length; i++) {
      if (css[i] === "{") depth++;
      if (css[i] === "}" && --depth === 0) {
        end = i + 1;
        break;
      }
    }
    out = css.slice(0, start) + css.slice(end);
  }
  return out
    .split("\n")
    .filter((l) => !/^\s*--color-[\w-]+\s*:/.test(l))
    .join("\n");
}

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
      [DEFAULT_SCALE, "rounded-sm"],
      [FONTS, '"Bricolage Grotesque"'],
      [BUNDLE, 'className="td-btn"'],
      [DEFAULT_BLUR, "backdrop-blur-md"],
      [DEFAULT_BLUR, "blur-sm"],
      [DURATION_NUM, "duration-120"],
      [DURATION_NUM, "motion-safe:duration-200"],
      [DURATION_ARB, "duration-[300ms]"],
      [MS_LITERAL, "transform 220ms ease-out"],
      [COBALT_FILL, "bg-brand"],
      [CORAL, "to-brand-end"],
      [GRADIENT, "bg-linear-135"],
      [GLASS, "bg-glass"],
      [OTHER_SHADOW, "shadow-lg"],
      [OTHER_SHADOW, "shadow-[0_1px_red]"],
      [LIKE_PASS, "text-like"],
      [DANGER_FILL, "bg-danger"],
      [ATTRIBUTION, "text-attribution"],
      [GOOGLE_COLOUR, "bg-google-fill"],
      [BRAND_UTILITY, "ring-brand"],
      [MARK, "tide-mark"],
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
      [DEFAULT_SCALE, "rounded-md"],
      [DEFAULT_BLUR, "backdrop-blur-glass"],
      [DEFAULT_BLUR, "backdrop-filter-none"],
      [DURATION_NUM, "duration-(--dur-press)"],
      [MS_LITERAL, "const FLY_MS = 260;"],
      [MS_LITERAL, "setTimeout(advance, FLY_MS)"],
      [MS_LITERAL, "BACKOFF_MS = [500, 1000, 2000]"],
      [BUNDLE, "std-x"],
      [BRAND_UTILITY, "text-on-brand"],
      [COBALT_FILL, "text-on-brand"],
      [OTHER_SHADOW, "shadow-(--shadow-card)"],
      [LIKE_PASS, "text-ink-muted"],
      [LIKE_PASS, "text-button"],
      [DANGER_FILL, "border-danger"],
      [GLASS, "backdrop-filter-none"],
      [MARK, 'import { TideMark } from "./tide-mark";'],
    ];
    for (const [re, s] of no) expect(s, String(re)).not.toMatch(re);

    expect(offScale("py-0.5 gap-[10px] mt-9 px-[13px]").length).toBe(4);
    expect(offScale("pt-[calc(--spacing(9)+env(safe-area-inset-top,0px))]")).toHaveLength(1);
    expect(offScale("-ms-2.5")).toEqual(["-ms-2.5"]);
    for (const good of [
      "p-6",
      "inset-0",
      "pb-[calc(--spacing(3)+env(safe-area-inset-bottom,0px))]",
      "items-end",
      "justify-end",
      "top-full",
    ]) {
      expect(offScale(good), good).toEqual([]);
    }
    expect("transition-transform active:scale-90".match(PRESS_SCALE)).not.toBeNull();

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

  it("no Bricolage, Arial, Geist or Google Fonts hosts", () => {
    expect(findings(appFiles, FONTS)).toEqual([]);
  });

  it("no reference-bundle names anywhere in src", () => {
    expect(findings(srcFiles, BUNDLE)).toEqual([]);
  });

  it("no default radius, shadow or blur scale", () => {
    expect(findings(appFiles, DEFAULT_SCALE)).toEqual([]);
    expect(findings(appFiles, DEFAULT_BLUR)).toEqual([]);
  });

  it("durations only come from tokens, apart from the deck's reduced-motion fade", () => {
    expect(occurrences(SWIPE_DECK, /motion-reduce:duration-\[200ms\]/)).toBe(1);
    const transform = (line: string) => line.split(REDUCED_MOTION_FADE).join("");
    expect(findings(codeFiles, DURATION_NUM, { transform })).toEqual([]);
    expect(findings(codeFiles, DURATION_ARB, { transform })).toEqual([]);
    expect(findings(codeFiles, MS_LITERAL, { transform })).toEqual([]);
  });

  it("spacing only on the scale, apart from Google's fixed values", () => {
    const bad: string[] = [];
    for (const f of codeFiles) {
      if (SPACING_EXEMPT.includes(f.rel)) continue;
      f.text.split("\n").forEach((line, i) => {
        for (const b of offScale(line)) bad.push(`${f.rel}:${i + 1}: ${b}`);
      });
    }
    expect(bad).toEqual([]);
  });

  it("every press scale has its own reduced-motion override", () => {
    const bad: string[] = [];
    for (const f of codeFiles) {
      f.text.split("\n").forEach((line, i) => {
        for (const m of line.matchAll(PRESS_SCALE)) {
          if (!line.includes(`motion-reduce:${m[1]}:scale-100`)) bad.push(`${f.rel}:${i + 1}: ${m[0]}`);
        }
      });
    }
    expect(bad).toEqual([]);
  });
});

describe("brand roles", () => {
  const UI = "s/[code]/views/ui.tsx";
  const V = "s/[code]/views/";

  it("cobalt fills only the primary button", () => {
    expect(onlyIn(COBALT_FILL, [UI])).toEqual([]);
    expect(occurrences(UI, COBALT_FILL)).toBe(1);
    const lines = codeFiles.find((f) => f.rel === UI)!.text.split("\n");
    const at = lines.findIndex((l) => COBALT_FILL.test(l));
    expect(lines.slice(Math.max(0, at - 1), at + 1).join("\n")).toMatch(/const primaryButton =/);
  });

  it("no other brand utility", () => {
    expect(onlyIn(BRAND_UTILITY, [])).toEqual([]);
  });

  it("coral only lives in the mark", () => {
    expect(onlyIn(CORAL, [])).toEqual([]);
  });

  it("no gradient utilities", () => {
    expect(onlyIn(GRADIENT, [])).toEqual([]);
  });

  it("the mark lives in tide-mark.tsx", () => {
    expect(onlyIn(MARK, [`${V}tide-mark.tsx`])).toEqual([]);
  });

  it("glass only on the nav (bottom capsule or desktop top bar) and the action buttons, with reduced transparency", () => {
    const allowed = [`${V}action-button.tsx`, "shell/bottom-nav.tsx", "shell/top-nav.tsx"];
    expect(onlyIn(GLASS, allowed)).toEqual([]);
    for (const rel of allowed) {
      const text = codeFiles.find((f) => f.rel === rel)?.text ?? "";
      expect(text, rel).toContain("reduce-transparency:bg-surface-raised");
      expect(text, rel).toContain("reduce-transparency:backdrop-filter-none");
    }
  });

  it("the button shadow only on the primary button", () => {
    expect(onlyIn(BUTTON_SHADOW, [UI])).toEqual([]);
    expect(occurrences(UI, BUTTON_SHADOW)).toBe(1);
  });

  it("the card shadow only on cards and the pop-up sheet", () => {
    expect(
      onlyIn(CARD_SHADOW, [`${V}activity-card.tsx`, `${V}place-card.tsx`, `${V}match-popup.tsx`]),
    ).toEqual([]);
  });

  it("no other shadows", () => {
    expect(onlyIn(OTHER_SHADOW, [])).toEqual([]);
  });

  it("like and pass colours only in the deck", () => {
    expect(onlyIn(LIKE_PASS, [`${V}action-button.tsx`, `${V}swipe-deck.tsx`])).toEqual([]);
  });

  it("danger is never a fill", () => {
    expect(onlyIn(DANGER_FILL, [])).toEqual([]);
  });

  it("attribution colour only in the Google Maps text", () => {
    expect(onlyIn(ATTRIBUTION, [`${V}google-maps-attribution.tsx`])).toEqual([]);
  });

  it("Google colours only in the Google button", () => {
    expect(onlyIn(GOOGLE_COLOUR, ["account/views/google-button.tsx"])).toEqual([]);
  });

  it("globals.css keeps coral inside the mark", () => {
    const css = appFiles.find((f) => f.rel === "globals.css")!.text;
    expect(css.match(/@utility tide-mark/g)).toHaveLength(1);
    expect(cssWithoutMarkAndColours(css)).not.toContain("brand-end");
    expect(css).toMatch(/@custom-variant reduce-transparency[^\n]*prefers-reduced-transparency/);
  });
});

const WIDTH_VARIANT =
  /(?<![\w-])@?(?:[2-7]?xl|[23]?xs|sm|md|lg|(?:max|min)-(?:\w+|\[[^\]]*\])|desktop):/g;
const TILE_GRID_FILES = [
  "s/[code]/views/picks-form.tsx",
  "account/interests/interests-form.tsx",
  "account/profiles/profile-editor.tsx",
  "f/[code]/friend-link-form.tsx",
];

function breakpointFindings(files: { rel: string; text: string }[]): string[] {
  const out: string[] = [];
  for (const { rel, text } of files) {
    text.split("\n").forEach((line, i) => {
      const at = `${rel}:${i + 1}`;
      for (const m of line.matchAll(WIDTH_VARIANT)) {
        if (m[0] === "desktop:") continue;
        if (m[0] === "sm:" && TILE_GRID_FILES.includes(rel)) {
          if (line.startsWith("sm:grid-cols-3", m.index) && !/[\w-]/.test(line[m.index + 14] ?? " "))
            continue;
        }
        out.push(`${at}: ${m[0]}`);
      }
      if (/(?<![\w-])sm:/.test(line) && /(?<![\w@-])desktop:/.test(line)) {
        out.push(`${at}: sm: with desktop:`);
      }
    });
  }
  return out;
}

describe("width breakpoints", () => {
  it("only the desktop breakpoint and the four tile grids", () => {
    expect(breakpointFindings(codeFiles)).toEqual([]);
    for (const rel of TILE_GRID_FILES) {
      const text = codeFiles.find((f) => f.rel === rel)?.text ?? "";
      expect(text.match(/sm:grid-cols-3/g) ?? [], rel).toHaveLength(1);
    }
  });

  it("breakpoint scan catches bad samples", () => {
    const bad = [
      "md:flex",
      "lg:grid-cols-2",
      "xl:p-4",
      "2xl:p-4",
      "max-desktop:hidden",
      "min-[900px]:flex",
      "max-[900px]:flex",
      "@md:flex",
      "sm:flex",
      "sm:grid-cols-3",
    ];
    for (const text of bad) {
      expect(breakpointFindings([{ rel: "x.tsx", text }]), text).toHaveLength(1);
    }
    expect(
      breakpointFindings([
        { rel: TILE_GRID_FILES[0], text: "sm:grid-cols-3 desktop:grid-cols-4" },
      ]),
    ).toHaveLength(1);
  });

  it("breakpoint scan skips lookalikes", () => {
    const fine = [
      "desktop:block",
      "desktop:mt-0",
      "hidden desktop:block",
      "items-center",
      "min-h-12",
      "max-w-(--size-column)",
      "https://example.com",
      "tall:pt-4",
      "motion-reduce:active:scale-100",
      "reduce-transparency:bg-surface-raised",
      'aria-hidden="true"',
    ];
    for (const text of fine) {
      expect(breakpointFindings([{ rel: "x.tsx", text }]), text).toEqual([]);
    }
    expect(
      breakpointFindings([{ rel: TILE_GRID_FILES[0], text: "sm:grid-cols-3" }]),
    ).toEqual([]);
  });

  it("globals.css defines one breakpoint and no width media query", () => {
    const css = appFiles.find((f) => f.rel === "globals.css")?.text ?? "";
    expect(css.match(/--breakpoint-[\w-]+\s*:/g)).toHaveLength(1);
    expect(css).not.toMatch(/@media[^{]*\b(?:min-|max-)?width/);
  });
});
