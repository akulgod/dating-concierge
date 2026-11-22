import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NUDGE_PICKED_MESSAGE } from "@/lib/core/nudge";

const read = (f: string) => readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const page = readFileSync(new URL("../page.tsx", import.meta.url), "utf8");
const nudgeSrc = readFileSync(new URL("../../../../lib/core/nudge.ts", import.meta.url), "utf8");
const pool = read("waiting-pool.tsx");

describe("places copy", () => {
  it("AT17: waiting before the guest joins", () => {
    expect(pool).toContain("Nice, you've picked. Now send this to the person you're deciding with.");
    expect(pool).toContain("Your cards appear once they've picked too. Come back to this link on this browser.");
    expect(pool).toContain("<ShareControls code={code} showStart={false} />");
  });

  it("AT17: waiting after the guest joins", () => {
    expect(pool).toContain('"Nice, you\'ve picked."');
    expect(pool.split("They haven't finished yet.").length - 1).toBe(1);
    expect(pool).toContain('label="Nudge them"');
    expect(pool).toContain("NUDGE_PICKED_MESSAGE");
    expect(pool).toContain("<RefreshPoller");
  });

  it("AT17: depends only on code, full, group, progress, area", () => {
    expect(pool).toContain(
      "export function WaitingPoolView({ code, full, group, progress, area }: { code: string; full: boolean; group: boolean; progress: Progress | null; area: string | null })",
    );
    // "Ideas around" legitimately contains "round", so it is removed before scanning.
    const body = pool.split("\n").filter((l) => !l.startsWith("import ")).map((l) => l.replace("Ideas around", ""));
    expect(body.filter((l) => /round|finishedAt|participants|swipe|count|deck|picks\b/i.test(l))).toEqual([]);
  });

  it("AT8/R6: area only on share, picks, waiting_pool and results", () => {
    expect(page.split("area={state.area}").length - 1).toBe(5);
    for (const v of ["JoinView", "FullView", "ExpiredView", "NotFoundView"]) {
      const lines = page.split("\n").filter((l) => l.includes(`<${v}`));
      expect(lines.length).toBeGreaterThan(0);
      for (const l of lines) expect(l).not.toMatch(/area/);
    }
    expect(read("dead-end.tsx")).not.toMatch(/area/);
    expect(read("join.tsx")).not.toMatch(/area/);
  });

  it("AT8: no area in share or nudge text", () => {
    expect(read("share-controls.tsx")).not.toMatch(/area/);
    expect(read("nudge-button.tsx")).not.toMatch(/area/);
    expect(nudgeSrc).not.toMatch(/area/);
  });

  it("AT43: no attribution wording", () => {
    const files = readdirSync(new URL("../", import.meta.url), { recursive: true, withFileTypes: true })
      .filter((d) => d.isFile() && /\.tsx?$/.test(d.name) && !d.name.endsWith(".test.ts"));
    expect(files.length).toBeGreaterThan(5);
    for (const d of files) {
      const src = readFileSync(`${d.parentPath}/${d.name}`, "utf8");
      expect(src, d.name).not.toMatch(/their picks|picked for you|because you|their deck|they chose/i);
    }
  });

  it("nudge message", () => {
    expect(NUDGE_PICKED_MESSAGE).toBe("I've picked, your turn:");
  });

  const results = read("results.tsx");
  const okBranch = results.slice(results.indexOf("const price = view.price"), results.indexOf("function PlaceRows"));
  const unavailable = results.slice(results.indexOf('view.status === "unavailable"'), results.indexOf("const price = view.price"));

  it("AT40: Swipe again posts the old code", () => {
    expect(results.split("fromCode={code}").length - 1).toBe(2);
  });

  it("AT38/A4/AT35: near-misses have no photos", () => {
    expect(results).toContain("<PlaceRows items={places.nearMisses} photos={false} />");
    expect(results).toContain("<PlaceRows items={places.matches} photos={true} />");
    expect(okBranch).toContain("{photos ? (");
    expect(okBranch).toContain("{photos && view.photo && (");
    expect(page).toMatch(/cards: mRefs, photo: "row"/);
    expect(page).toMatch(/cards: nRefs, photo: "none"/);
  });

  it("AT56: row attribution", () => {
    expect(results).toContain("<GoogleMapsText />");
    expect(results).toContain("showAvatar={false}");
    expect(results).not.toContain("GoogleMapsLogo");
    expect(okBranch.indexOf("<GoogleMapsText />")).toBeGreaterThan(okBranch.indexOf("<PhotoCredit"));
  });

  it("AT55: couldn't-load row", () => {
    expect(results).toMatch(/Couldn(')?(&apos;)?t load details\./);
    expect(unavailable).not.toContain("GoogleMapsText");
    expect(unavailable).not.toContain("PhotoCredit");
  });

  it("R6: results area line", () => {
    expect(results).toContain("Ideas around {area}");
  });
});
