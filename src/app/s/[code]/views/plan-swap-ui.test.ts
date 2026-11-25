import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const swap = read("./swappable-plan.tsx");
const results = read("./results.tsx");
const logEvent = read("../../../../lib/core/log-event.ts");
const rules = read("../../../../lib/core/plan-swap.ts");

describe("swappable plan wiring", () => {
  it("AT3: no participant prop", () => {
    expect(swap).toContain("export function SwappablePlan({ plan, kind, rows, titles }");
    expect(swap).not.toMatch(/creator|participant|callerId|isCreator|groupSize/);
  });
  it("AT11: built from the match list only", () => {
    const el = results.match(/<SwappablePlan[\s\S]*?\/>/)?.[0] ?? "";
    expect(el).not.toBe("");
    expect(el).not.toMatch(/nearMiss/);
    expect(results).toContain('places.matches.map((v) => [v.id, <PlaceRow view={v} photos={true} as="div" />])');
    expect(results).toContain('matches.map((a) => [a.id, <ActivityRow a={a} as="div" />])');
    expect(swap).not.toMatch(/nearMiss/);
  });
  it("AT14: no requests, storage or logging", () => {
    expect(swap).not.toMatch(
      /fetch\(|useRouter|router\.|"use server"|actions|startTransition|useActionState|localStorage|sessionStorage|document\.cookie|document\.title|history\.|location\.|logEvent|console\.|@vercel\/analytics|track\(|<form|<Link|href=/,
    );
    expect(logEvent).not.toMatch(/swap/i);
    expect(results).not.toMatch(/actions/);
  });
  it("AT16: no button without options", () => {
    expect(swap.indexOf("opts.length > 0 ?")).toBeGreaterThanOrEqual(0);
    expect(swap.indexOf("opts.length > 0 ?")).toBeLessThan(swap.indexOf("<button"));
    expect(swap.match(/<button/g)).toHaveLength(1);
  });
  it("AT17: plan always rendered", () => {
    expect(swap).not.toContain("return null");
    expect(swap).toContain("plan.blocks.map(");
    expect(swap).toContain("<ol");
  });
  it("AT20: no promise words", () => {
    for (const f of [results, swap, rules]) expect(f).not.toMatch(/interest|profile|invitee|we'll change|\bupdate/i);
    expect(swap).toContain("planExplanation(kind, ready && anySwappable(plan, state.placed))");
  });
  it("AT21: hydration gate", () => {
    expect(swap).toContain("useSyncExternalStore(subscribeNever, () => true, () => false)");
    expect(swap).toContain("ready ? swapOptions(plan, state.placed, b) : []");
  });
  it("AT22: accessibility wiring", () => {
    expect(swap.trimStart().startsWith('"use client"')).toBe(true);
    for (const s of [
      "aria-expanded", "aria-controls", 'role="status"', 'aria-live="polite"', '"Escape"', "KEEP_THIS",
      "SWAP_IN", "SWAP_HINT", "SecondaryButton", 'className="sr-only"', ".focus(", "tabIndex={-1}",
    ]) {
      expect(swap).toContain(s);
    }
    expect(swap).toContain("aria-controls={state.open === b ? `swap-${b}` : undefined}");
  });
});
