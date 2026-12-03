import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dayTiles } from "@/lib/core/plan-day";

const dir = new URL("./", import.meta.url);
const read = (f: string) => readFileSync(new URL(f, dir), "utf8");

describe("setup screens", () => {
  it("AT3: tiles are buttons and the heading takes focus", () => {
    const s = read("choice-screen.tsx");
    for (const t of ["<PickTile", "tabIndex={-1}", ".focus(", 'role="group"']) expect(s).toContain(t);
  });

  it("copy: When", () => {
    const s = read("when-step.tsx");
    for (const t of ["When are we doing this?", '"From"', '"Until"', "Lock it in", "Pick between 1 and 12 hours.", "formatWindow", "TIME_OPTIONS"])
      expect(s).toContain(t);
  });

  it("copy: Which day?", () => {
    const s = read("day-step.tsx");
    for (const t of ["Which day?", "dayTiles(", "DAY_UNSURE", "NOT_SURE", "localDate(new Date())", "useState(() =>", '"📅"'])
      expect(s).toContain(t);
    expect(s.startsWith('"use client"')).toBe(true);
  });

  it("AT36: eight tiles", () => {
    expect(dayTiles("2026-11-24")).toHaveLength(7);
    expect(read("day-step.tsx").split("NOT_SURE").length - 1).toBe(2); // import and the one options entry
    expect(read("day-step.tsx").split("...NOT_SURE").length - 1).toBe(1);
  });

  it("Which day? is wired between When and Where", () => {
    const s = read("setup-flow.tsx");
    const w = s.indexOf('case "when":');
    const d = s.indexOf('case "day":');
    const h = s.indexOf('case "where":');
    expect(w).toBeGreaterThan(-1);
    expect(d).toBeGreaterThan(w);
    expect(h).toBeGreaterThan(d);
    const c = s.slice(d, h);
    expect(c).toContain("<DayStep");
    expect(c).toContain('dispatch({ type: "day", day })');
  });

  it("AT40: Which day? has no URL or storage", () => {
    const s = read("day-step.tsx");
    for (const b of ["useRouter", "router.", "history.", "useSearchParams", "localStorage", "sessionStorage", "document.title", "window.location"])
      expect(s).not.toContain(b);
  });

  it("copy: Who", () => {
    const s = read("who-step.tsx");
    for (const t of ["Who's coming?", "That's us", 'aria-live="polite"', "disabled="]) expect(s).toContain(t);
    // The tile labels live with WHO_TILES, which who-step.tsx renders.
    const flow = readFileSync(new URL("../../lib/core/setup-flow.ts", import.meta.url), "utf8");
    for (const t of ["Just me", "The two of us", "Double date", "A group"]) expect(flow).toContain(t);
    expect(s).toContain("WHO_TILES");
  });

  it("AT6: the error is an alert", () => {
    const s = read("when-step.tsx");
    expect(s).toContain('role="alert"');
    expect(s).toContain("isValidWindow");
  });

  it("R7: no URL or storage", () => {
    const banned = ["useRouter", "router.", "history.", "useSearchParams", "localStorage", "sessionStorage", "document.title", "window.location"];
    for (const f of readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"))) {
      const s = read(f);
      for (const b of banned) expect(s, `${f} ${b}`).not.toContain(b);
    }
  });

  it("copy: Occasion", () => {
    const s = read("setup-flow.tsx");
    for (const t of ["What's the occasion?", "stepIndicator(", "OCCASIONS"]) expect(s).toContain(t);
  });

  it("AT9/AT58: Where form has no storage or URL", () => {
    const s = readFileSync(new URL("../create-form.tsx", dir), "utf8");
    for (const b of ["localStorage", "sessionStorage", "history.", "useRouter"]) expect(s).not.toContain(b);
  });

  it("AT60: dead ends open an empty setup", () => {
    const s = readFileSync(new URL("../s/[code]/views/dead-end.tsx", dir), "utf8");
    expect(s).toContain('<SetupLauncher label="Start a new one"');
    expect(s).not.toContain("prefill=");
    expect(s).not.toContain('href="/"');
  });

  const results = () => readFileSync(new URL("../s/[code]/views/results.tsx", dir), "utf8");
  const page = () => readFileSync(new URL("../s/[code]/page.tsx", dir), "utf8");

  it("AT56: results open the pre-filled setup", () => {
    const s = results();
    expect(s).toContain('<SetupLauncher label="Swipe again"');
    expect(s).toContain('<SetupLauncher label="Start a new one"');
    expect(s).toContain("fromCode={code}");
    expect(s.split("prefill={prefill}").length - 1).toBe(2);
    expect(s).not.toContain("StartButton");
  });

  it("AT56: page passes the stored answers", () => {
    const m = page().match(/prefillFrom\(([^)]*)\)/);
    expect(m?.[1]).toContain("setup: state.session.setup");
    expect(m?.[1]).toContain("areaText: state.session.areaText");
    expect(m?.[1]).toContain("groupSize: state.session.groupSize");
  });

  it("AT58a: the raw stored area, not the visible one", () => {
    const m = page().match(/prefillFrom\(([^)]*)\)/);
    expect(m?.[1]).toContain("state.session.areaText");
    expect(m?.[1]).not.toContain("state.area");
  });

  it("AT58: results build no URL", () => {
    const s = results();
    expect(s).not.toMatch(/href=.*fromCode/);
    expect(s).not.toMatch(/\?\w+=/);
  });
});

describe("plan-setup review fixes", () => {
  const rd = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  it("one suggester per flow, and the Where step takes focus", () => {
    expect(rd("./setup-flow.tsx")).toContain("useAreaSuggesterHost()");
    expect(rd("../use-area-suggestions.ts")).toContain("createAreaSuggester(");
    expect(rd("../area-combobox.tsx")).not.toContain("createAreaSuggester");
    expect(rd("../create-form.tsx")).toMatch(/querySelector<HTMLInputElement>\("#area"\)\?\.focus\(\)/);
  });
});

describe("solo-only setup", () => {
  const flow = read("setup-flow.tsx");
  const form = read("../create-form.tsx");

  it("solo-only mode is opt-in", () => {
    for (const n of [
      "{ soloOnly: mixIn !== undefined }",
      "stepIndicator(s.step, s.soloOnly)",
      "onBack={mixIn?.onBack}",
      "mixIn={mixIn ? mixIn.sets.map(encodeMixIn) : undefined}",
    ])
      expect(flow).toContain(n);
    const launcher = flow.slice(flow.indexOf("export function SetupLauncher"), flow.indexOf("export function SetupFlow"));
    expect(launcher).not.toContain("mixIn");
  });

  it("the sets go only as hidden chip fields", () => {
    expect(form).toContain('type="hidden" name={MIX_IN_FIELD} value={v}');
    expect(form).toContain('import { MIX_IN_FIELD } from "@/lib/core/mix-in"');
    for (const src of [flow, form]) {
      expect(src).not.toMatch(/profile|friend/i);
      expect(src).not.toMatch(/name=\{`/);
    }
  });

  it("no URL, history or storage", () => {
    for (const src of [flow, form])
      for (const n of ["useRouter", "router.", "history.", "useSearchParams", "localStorage", "sessionStorage", "document.title", "window.location"])
        expect(src).not.toContain(n);
  });
});
