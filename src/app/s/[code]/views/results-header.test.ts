import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync(new URL("./results.tsx", import.meta.url), "utf8");
const swappable = readFileSync(new URL("./swappable-plan.tsx", import.meta.url), "utf8");
const page = readFileSync(new URL("../../../page.tsx", import.meta.url), "utf8");

const split = src.indexOf('label="Swipe again"');
const matchesBranch = src.slice(0, split);
const noMatchBranch = src.slice(split);

describe("results header", () => {
  it("the match mark leads results with a match", () => {
    const header = matchesBranch.slice(matchesBranch.lastIndexOf("<ScreenHeader"));
    expect(header).toContain('<ScreenHeader mark="match"');
    expect(header).not.toContain("emoji=");
    expect(noMatchBranch).toContain('emoji="🤏"');
    expect(noMatchBranch).not.toContain("mark=");
  });

  it("headings unchanged", () => {
    for (const t of [
      '"Your picks"',
      '"Your group said yes to:"',
      '"You both said yes to:"',
      '"Nothing grabbed you this time."',
      '"No perfect match this time."',
      '"You were close on these:"',
      `"You didn't overlap on anything this time. Fresh deck?"`,
    ]) {
      expect(src).toContain(t);
    }
    for (const t of ['"One of you liked each of these."', '"Some of you liked each of these."']) {
      expect(src.split(t).length - 1).toBe(1);
    }
  });

  it("no primary on match results; Swipe again is the one primary", () => {
    for (const t of [
      'label="Start a new one" variant="secondary"',
      'label="Swipe again" variant="primary"',
      "before={matchActions}",
      "before={noMatchActions}",
    ]) {
      expect(src).toContain(t);
    }
    expect(src).not.toContain("PrimaryButton");
  });

  it("rows never animate or carry marks", () => {
    expect(src).not.toMatch(/animate-|transition|delay-|stagger|motion-safe/);
    const frame = "flex items-start gap-4 rounded-md bg-surface-sunken p-3 text-left text-ink";
    expect(src).toContain(`<Tag className="${frame}">`);
    expect(src).toContain(`const frame = "${frame}"`);
  });

  it("the swap tile is a full tap target", () => {
    expect(swappable).toContain("flex min-h-12 w-full items-center justify-between gap-3 text-left text-body-sm text-ink");
  });

  it("the landing page has no emoji lead", () => {
    expect(page).toContain('mark="landing"');
    expect(page).toContain("tall:pt-4");
    expect(page).not.toContain("emoji=");
  });
});
