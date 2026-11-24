import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { OCCASIONS } from "@/lib/core/setup";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const page = read("../page.tsx");
const join = read("./join.tsx");
const summary = read("./summary-line.tsx");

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

describe("plan-setup summary line and join occasion", () => {
  it("AT40: the day only via the summary", () => {
    expect(page).not.toMatch(/formatDay|plan_day|setup\.day/);
    expect(join).not.toMatch(/day/i);
  });
  it("AT11: summary on the six allowed views only", () => {
    for (const v of ["share", "picks", "waiting_picks", "waiting_pool", "waiting"]) {
      expect(block(v)).toMatch(/withSummary\(|<SummaryLine/);
    }
    // Results renders it inside the setup launcher, so it hides when the flow opens.
    expect(block("results")).not.toContain("withSummary(");
    expect(block("results")).toContain("summary={summary}");
    expect(block("results").match(/summary=\{summary\}/g)).toHaveLength(2);
    const results = read("./results.tsx");
    expect(results).toContain("<SummaryLine");
    expect(results).toMatch(/<SetupLauncher[^>]*>\s*\{summaryEl\}/);
    for (const v of ["not_found", "expired", "full", "join", "swipe"]) {
      expect(block(v)).not.toMatch(/withSummary\(|<SummaryLine/);
    }
  });

  it("AT11: summary text from the core", () => {
    expect(page).toContain("summaryLine(state.session.setup, state.session.groupSize)");
  });

  it("R12: join gets only the occasion", () => {
    expect(page).toContain("<JoinView code={code} occasion={");
    expect(page).toContain("occasionInfo(");
    expect(block("join")).not.toMatch(/time|area|participants|summary/);
  });

  it("AT19: no occasion = today's join screen", () => {
    expect(join).toContain("Someone wants to decide what to do with you.");
    expect(join).toContain("you&apos;ll only see what you <em>both</em> like.");
    expect(join).toMatch(/occasion &&|occasion !== null/);
  });

  it("AT20: occasion line before the heading", () => {
    expect(join.indexOf("occasion.emoji")).toBeGreaterThanOrEqual(0);
    expect(join.indexOf("occasion.emoji")).toBeLessThan(join.indexOf("<ScreenHeader"));
  });

  it("AT10/AT18: no per-session metadata", () => {
    const root = fileURLToPath(new URL("..", import.meta.url));
    for (const f of walk(root).filter((p) => !/\.test\.tsx?$/.test(p))) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/generateMetadata|export const metadata/);
    }
    const layout = readFileSync(new URL("../../../layout.tsx", import.meta.url), "utf8");
    for (const o of OCCASIONS) expect(layout).not.toContain(o.label);
  });

  it("summary styling uses tokens", () => {
    expect(summary).toContain("bg-surface-sunken");
    expect(summary).toContain("text-ink");
    expect(summary).not.toMatch(/#|white|black|dark:/);
  });
});
