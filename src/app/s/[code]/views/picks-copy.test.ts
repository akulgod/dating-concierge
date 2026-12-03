import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLACES_CHIP_IDS, chipLabel } from "@/lib/core/places";

const form = readFileSync(new URL("./picks-form.tsx", import.meta.url), "utf8");
const view = readFileSync(new URL("./picks.tsx", import.meta.url), "utf8");

const page = readFileSync(new URL("../page.tsx", import.meta.url), "utf8");
const sessionsDb = readFileSync(new URL("../../../../lib/db/sessions.ts", import.meta.url), "utf8");

describe("picks screen copy", () => {
  it("the mix-in line is count only", () => {
    expect(form).toContain("We'll mix in the interests of 1 saved friend or group.");
    expect(form).toContain("We'll mix in the interests of ${mixInCount} saved friends and groups.");
    expect(form).toContain("mixInCount > 0 &&");
    for (const src of [form, view]) {
      expect(src).not.toMatch(/profile/i);
      expect(src).not.toContain("mixIns");
    }
  });

  it("the view passes only the count", () => {
    expect(view).toContain("mixInCount={mixInCount}");
    expect(page.split("mixInCount={state.session.mixInCount}").length - 1).toBe(1);
  });

  it("the session row keeps the count, not the sets", () => {
    expect(sessionsDb).toContain("mixInCount: storedMixIns(data.mix_in).length");
    const lines = sessionsDb.split("\n").filter((l) => l.includes("mix_in"));
    expect(lines.filter((l) => !l.includes("plan_day") && !l.includes("mixInCount"))).toEqual([]);
  });

  it("AT35: the only helper text is the reassurance line", () => {
    const line = "The other person never sees what you type.";
    expect(form.split(line).length - 1).toBe(1);
  });

  it("AT35: no processing disclosure", () => {
    const banned = /OpenAI|\bAI\b|processed|stored|thrown away/;
    expect(form).not.toMatch(banned);
    expect(view).not.toMatch(banned);
  });

  it("AT35: the box is labelled optional", () => {
    expect(form).toContain("Anything specific? (optional)");
  });

  it("R2: six chips in spec order", () => {
    const labels = ["Food & drink", "Entertainment", "Active", "Outdoors", "Culture", "Chill"];
    const at = labels.map((l) => form.indexOf(`label: "${l}"`));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("R4: maxLength uses MAX_TEXT_LENGTH", () => {
    expect(form).toContain("maxLength={MAX_TEXT_LENGTH}");
  });

  const placesChips = [
    ["eat", "🍜", "Eat"],
    ["drinks", "🍸", "Drinks"],
    ["coffee", "☕", "Coffee"],
    ["games", "🎳", "Games"],
    ["parks", "🌳", "Parks"],
    ["museums", "🖼️", "Museums"],
  ] as const;

  it("AT9: places chips in spec order", () => {
    const at = placesChips.map(([id, emoji, l]) => {
      expect(form).toContain(`id: "${id}", emoji: "${emoji}", label: "${l}"`);
      return form.indexOf(`label: "${l}"`);
    });
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("AT9: the chip set comes from the session", () => {
    expect(form).toContain('chipSet === "places"');
  });

  it("places labels match core", () => {
    expect(placesChips.map((c) => c[2])).toEqual(PLACES_CHIP_IDS.map(chipLabel));
    expect(placesChips.map((c) => c[0])).toEqual([...PLACES_CHIP_IDS]);
  });
});
