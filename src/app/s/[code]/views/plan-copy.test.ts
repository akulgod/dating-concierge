import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { NUDGE_RESULTS_MESSAGE } from "@/lib/core/nudge";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const page = read("../page.tsx");
const results = read("./results.tsx");
const section = read("./swappable-plan.tsx");
const swipes = read("../../../../lib/db/swipes.ts");

function block(view: string): string {
  const start = page.indexOf(`case "${view}":`);
  expect(start).toBeGreaterThanOrEqual(0);
  const next = page.indexOf("case ", start + 5);
  return page.slice(start, next === -1 ? undefined : next);
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = `${dir}/${f}`;
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe("planner results wiring", () => {
  it("AT1/R10/AT34: plan section structure", () => {
    for (const s of ["Your plan", "<ol", "<li", 'aria-labelledby="plan-heading"', "tileLine(", "{plan.note}", "FREE_TIME_SUBLINE"]) {
      expect(section).toContain(s);
    }
    expect(section.indexOf("tileLine(")).toBeLessThan(section.indexOf("rows[id]"));
    expect(section.trimStart().startsWith('"use client"')).toBe(true);
  });
  it("AT2/R11: Also a match", () => {
    expect(section).toContain("Also a match");
    expect(section).toContain("also.length > 0");
    expect(results).toContain("<PlaceRows items={places.matches} photos={true} />");
    expect(results).toContain("<ActivityRows items={matches} />");
  });
  it("AT8: Free time", () => {
    const i = section.indexOf("id === null ?");
    expect(i).toBeGreaterThanOrEqual(0);
    expect(section.indexOf("FREE_TIME_SUBLINE", i)).toBeGreaterThan(i);
  });
  it("AT28: no plan with near-misses", () => {
    const tail = results.slice(results.indexOf('label="Swipe again"'));
    expect(tail).not.toContain("PlanSection");
    expect(tail).not.toContain("plan.");
  });
  it("AT29/AT30: plan only on results", () => {
    const r = block("results");
    expect(page.match(/resultsPlan\(/g)).toHaveLength(2);
    expect(r.match(/resultsPlan\(/g)).toHaveLength(2);
    expect(page.match(/loadPlaceDetailsViews\(/g)).toHaveLength(1);
    expect(r.match(/loadPlaceDetailsViews\(/g)).toHaveLength(1);
    const body = page.slice(page.indexOf("switch (state.view)"));
    expect(body.replace(r, "")).not.toMatch(/Plan|hours/);
    const dir = fileURLToPath(new URL(".", import.meta.url));
    for (const f of walk(dir)) {
      if (/(results\.tsx|swappable-plan\.tsx)$/.test(f) || /\.test\.ts$/.test(f)) continue;
      const t = readFileSync(f, "utf8");
      expect(t, f).not.toMatch(/PlanSection|SwappablePlan|results-plan|core\/planner|core\/plan-swap/);
    }
  });
  it("AT21: masks per row type", () => {
    const r = block("results");
    expect(r).toContain('cards: mRefs, photo: "row", hours: wantsHours(');
    expect(r).toContain('loadPlaceViews({ code, sessionId: sid, cards: nRefs, photo: "none" })');
    const s = block("swipe");
    expect(s).toContain("loadPlaceViews(");
    expect(s).not.toContain("loadPlaceDetailsViews");
    expect(r.slice(r.indexOf("getActivitiesInCatalogueOrder("))).not.toContain("loadPlace");
  });
  it("AT5: curated path", () => {
    const r = block("results");
    expect(r).toContain("roleForSlug(a.slug)");
    expect(r).toContain("place: false, hours: null");
    const a = swipes.indexOf("getActivitiesInCatalogueOrder");
    const d = swipes.indexOf("export async function getDeckActivities");
    expect(swipes.slice(a, a + 400)).toContain("slug");
    expect(swipes.slice(d, a)).not.toContain("slug");
  });
  it("AT22: hours stay in the page branch", () => {
    for (const el of page.match(/<ResultsView[\s\S]*?\/>/g) ?? []) expect(el).not.toMatch(/hours/);
    expect(block("results")).toContain("mLoaded.map((x) => x.view)");
    expect(results).not.toMatch(/hours|periods|OpeningHours/);
    expect(section).not.toMatch(/hours|periods|OpeningHours/);
  });
  it("AT23: no retry on results rows", () => {
    expect(results).not.toContain("Try again");
    expect(results).not.toContain("/card/");
  });
  it("AT16: never says why", () => {
    expect(results).not.toMatch(/closed|open now|opening/i);
    expect(section).not.toMatch(/closed|open now|opening/i);
  });
  it("R21: no counts", () => {
    expect(section).not.toMatch(/\d+ of \d+|liked by|count|everyone|unanimous|all of you/i);
  });
  it("AT32: nothing logged or titled", () => {
    const files = [section, read("../../../../lib/core/planner.ts"), read("../../../../lib/core/results-plan.ts"), read("../../../../lib/core/opening-hours.ts")];
    for (const f of files) expect(f).not.toMatch(/logEvent\(|console\.|<title|metadata|fetch\(/);
    // The My Plans events and their comment are the only mentions; the planner logs nothing.
    const logSource = read("../../../../lib/core/log-event.ts").replace(/my_plans_\w+|My Plans:[^\n]*/g, "");
    expect(logSource).not.toContain("plan");
    expect(NUDGE_RESULTS_MESSAGE).not.toMatch(/plan|PM|AM|Nov|Dec/);
  });
});
