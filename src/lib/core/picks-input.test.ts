import { afterEach, describe, expect, it, vi } from "vitest";
import { PicksInputSchema, chipsMatchSet } from "./picks-input";
import { CATEGORY_IDS } from "./categories";
import { logEvent } from "./log-event";
import { CATALOGUE } from "./catalogue.fixture";

const good = { code: "abcdefghij12", categories: ["food-drink", "outdoors", "chill"], text: "" };
const parse = (o: object) => PicksInputSchema.safeParse({ ...good, ...o });

describe("PicksInputSchema", () => {
  it("accepts 3 chips and no text", () => {
    const r = parse({});
    expect(r.success).toBe(true);
    expect(r.data?.text).toBeNull();
  });
  it("accepts all 6 chips", () => {
    expect(parse({ categories: [...CATEGORY_IDS] }).success).toBe(true);
  });
  it("AT23: rejects 2 chips", () => {
    expect(parse({ categories: ["chill", "active"] }).success).toBe(false);
  });
  it("AT23: rejects 7 values", () => {
    expect(parse({ categories: [...CATEGORY_IDS, "chill"] }).success).toBe(false);
  });
  it("AT23: rejects a duplicated chip", () => {
    expect(parse({ categories: ["chill", "chill", "active"] }).success).toBe(false);
  });
  it("AT23: rejects an unknown value", () => {
    expect(parse({ categories: ["food-drink", "active", "nightlife"] }).success).toBe(false);
  });
  it("rejects non-array categories", () => {
    expect(parse({ categories: "chill" }).success).toBe(false);
  });
  it("AT22: accepts exactly 200 chars after trimming", () => {
    const r = parse({ text: "  " + "a".repeat(200) + "  " });
    expect(r.success).toBe(true);
    expect(r.data?.text).toHaveLength(200);
  });
  it("AT22: rejects 201 chars after trimming", () => {
    expect(parse({ text: "a".repeat(201) }).success).toBe(false);
  });
  it("AT22/AT46: whitespace-only is no text", () => {
    const r = parse({ text: "   " });
    expect(r.success).toBe(true);
    expect(r.data?.text).toBeNull();
  });
  it("null and undefined text mean no text", () => {
    for (const text of [null, undefined]) {
      const r = parse({ text });
      expect(r.success).toBe(true);
      expect(r.data?.text).toBeNull();
    }
  });
  it("trims text", () => {
    expect(parse({ text: "  bowling " }).data?.text).toBe("bowling");
  });
  it("rejects raw text over 2000 chars even if mostly whitespace", () => {
    expect(parse({ text: " ".repeat(2001) }).success).toBe(false);
  });
  it("rejects non-string text", () => {
    expect(parse({ text: 123 }).success).toBe(false);
    expect(parse({ text: {} }).success).toBe(false);
  });
  it("rejects a bad code", () => {
    expect(parse({ code: "x!" }).success).toBe(false);
  });
});

describe("places chips", () => {
  it("AT9: places ids pass the shape check", () => {
    expect(parse({ categories: ["eat", "parks", "museums"] }).success).toBe(true);
  });
  it("mixed sets pass the shape check but not chipsMatchSet", () => {
    const c = ["eat", "chill", "parks"];
    expect(parse({ categories: c }).success).toBe(true);
    expect(chipsMatchSet(c, "places")).toBe(false);
    expect(chipsMatchSet(c, "classic")).toBe(false);
  });
  it("AT9/AT45: chipsMatchSet", () => {
    expect(chipsMatchSet(["eat", "drinks", "coffee"], "places")).toBe(true);
    expect(chipsMatchSet(["eat", "drinks", "coffee"], "classic")).toBe(false);
    expect(chipsMatchSet(["chill", "active", "culture"], "classic")).toBe(true);
    expect(chipsMatchSet(["chill", "active", "culture"], "places")).toBe(false);
  });
  it("AT9: 2 places chips rejected", () => {
    expect(parse({ categories: ["eat", "drinks"] }).success).toBe(false);
  });
  it("duplicate places chip rejected", () => {
    expect(parse({ categories: ["eat", "eat", "drinks"] }).success).toBe(false);
  });
  it("unknown id rejected", () => {
    expect(parse({ categories: ["eat", "drinks", "cinema"] }).success).toBe(false);
  });
});

describe("logEvent", () => {
  afterEach(() => vi.restoreAllMocks());
  it("warns with the exact prefixed event", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    logEvent("picks_failed");
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith("[preferences] picks_failed");
  });
});

describe("catalogue fixture", () => {
  it("has 25 activities with unique ids and positions 1..25", () => {
    expect(CATALOGUE).toHaveLength(25);
    expect(new Set(CATALOGUE.map((a) => a.id)).size).toBe(25);
    expect(CATALOGUE.map((a) => a.position)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
  });
  it("every fixture category is in CATEGORY_IDS", () => {
    for (const a of CATALOGUE) expect(CATEGORY_IDS).toContain(a.category);
  });
});
