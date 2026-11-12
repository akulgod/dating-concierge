import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const form = readFileSync(new URL("./picks-form.tsx", import.meta.url), "utf8");
const view = readFileSync(new URL("./picks.tsx", import.meta.url), "utf8");

describe("picks screen copy", () => {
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
});
