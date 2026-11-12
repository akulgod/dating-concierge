import { describe, expect, it } from "vitest";
import { CATALOGUE, byTitle } from "./catalogue.fixture";
import { ModelOutputSchema, resolveModelIds } from "./model-output";

describe("resolveModelIds", () => {
  it("AT37: ['workshop'] -> Try a class", () => {
    expect(resolveModelIds(["workshop"], CATALOGUE)).toEqual([byTitle("Try a class").id]);
  });
  it("AT39: drops unknown, duplicate and retired slugs", () => {
    const active = CATALOGUE.filter((a) => a.slug !== "museum");
    expect(
      resolveModelIds(["bowling", "not-a-real-id", "bowling", "museum"], active),
    ).toEqual([byTitle("Bowling").id]);
  });
  it("AT40: keeps the first 5 of 8 valid slugs, in model order", () => {
    const slugs = ["karaoke", "bowling", "hike", "arcade", "picnic", "museum", "theatre", "spa-day"];
    const expected = slugs.slice(0, 5).map((s) => CATALOGUE.find((a) => a.slug === s)!.id);
    expect(resolveModelIds(slugs, CATALOGUE)).toEqual(expected);
  });
  it("valid empty list -> []", () => {
    expect(resolveModelIds([], CATALOGUE)).toEqual([]);
  });
});

describe("ModelOutputSchema", () => {
  it("accepts {ids: []} and {ids: ['x']}", () => {
    expect(ModelOutputSchema.safeParse({ ids: [] }).success).toBe(true);
    expect(ModelOutputSchema.safeParse({ ids: ["x"] }).success).toBe(true);
  });
  it("rejects extra keys, a missing ids, non-string items", () => {
    expect(ModelOutputSchema.safeParse({ ids: [], note: "x" }).success).toBe(false);
    expect(ModelOutputSchema.safeParse({ activities: ["bowling"] }).success).toBe(false);
    expect(ModelOutputSchema.safeParse({ ids: [1] }).success).toBe(false);
  });
});
