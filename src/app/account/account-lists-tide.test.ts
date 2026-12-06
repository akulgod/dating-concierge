import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const count = (s: string, needle: string) => s.split(needle).length - 1;

const BACK_LINK =
  'className="inline-flex min-h-12 items-center justify-center text-body-sm text-ink-muted underline underline-offset-4"';

describe("account list screens", () => {
  it("keeps Friends' Edit and Delete as underlined text buttons", () => {
    const list = read("profiles/profiles-list.tsx");
    expect(list).toContain(
      'const textButton = "min-h-12 px-2 text-body-sm text-ink-muted underline underline-offset-4";',
    );
    expect(count(list, "className={textButton}")).toBe(2);
    const ui = read("../s/[code]/views/ui.tsx");
    const buttons = ui.slice(ui.indexOf("const primaryButton"), ui.indexOf("export function PrimaryButton"));
    expect(buttons.length).toBeGreaterThan(0);
    expect(buttons).not.toContain("underline");
  });

  it("shows My Plans entries as flat cards with stacked buttons", () => {
    const plans = read("plans/plans-view.tsx");
    expect(plans).toContain("flex flex-col gap-3 rounded-card bg-surface-raised p-6");
    expect(plans).not.toContain("flex-wrap");
    expect(plans).not.toContain("gap-2");
    expect(plans).not.toContain("shadow-");
  });

  it("puts Plan for friends in the bottom group, after the lists", () => {
    const list = read("profiles/profiles-list.tsx");
    expect(count(list, "<ScreenActions>")).toBe(1);
    const at = list.indexOf("<ScreenActions>");
    expect(list.indexOf("Plan for friends")).toBeGreaterThan(at);
    expect(list.indexOf('id="groups-heading"')).toBeLessThan(at);
  });

  it("wraps screen-level buttons in a bottom group on the other views", () => {
    for (const f of [
      "profiles/friends-planner.tsx",
      "interests/interests-form.tsx",
      "plans/load-failed.tsx",
      "profiles/load-failed.tsx",
      "interests/load-failed.tsx",
    ]) {
      expect(count(read(f), "<ScreenActions>"), f).toBe(1);
    }
    const form = read("interests/interests-form.tsx");
    const block = form.slice(form.indexOf("<ScreenActions>"), form.indexOf("</ScreenActions>"));
    expect(block).toContain('type="submit"');
    expect(block).toContain('role="status"');
    const plans = read("plans/plans-view.tsx");
    expect(count(plans, "<ScreenActions>")).toBe(1);
    const pb = plans.slice(plans.indexOf("<ScreenActions>"), plans.indexOf("</ScreenActions>"));
    expect(pb).toContain("Start a plan");
  });

  it("makes every back link 48px tall", () => {
    for (const f of [
      "profiles/profiles-view.tsx",
      "profiles/load-failed.tsx",
      "interests/interests-view.tsx",
      "interests/load-failed.tsx",
    ]) {
      expect(read(f), f).toContain(BACK_LINK);
    }
  });
});
