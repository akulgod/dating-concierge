import { describe, expect, it } from "vitest";
import {
  announceCount, fillTextFor, filterPredictions, SuggestReplySchema, suggestableText,
  type RawPrediction,
} from "./area-suggest";

const p = (over: Partial<RawPrediction> = {}): RawPrediction => ({
  placeId: "ChIJkp1",
  types: ["sublocality_level_1", "sublocality", "political", "geocode"],
  main: "Koregaon Park",
  secondary: "Pune, Maharashtra, India",
  ...over,
});

describe("suggestableText", () => {
  it("AT1/AT2: under 3 trimmed chars is refused", () => {
    for (const raw of ["Ko", "  Pu  ", ""]) expect(suggestableText(raw)).toBeNull();
    expect(suggestableText("Pun")).toBe("Pun");
    expect(suggestableText("  Kore ")).toBe("Kore");
  });
  it("AT4: over 60 is refused", () => {
    expect(suggestableText("a".repeat(61))).toBeNull();
    expect(suggestableText("a".repeat(60))).toBe("a".repeat(60));
  });
  it("AT4: contact-like is refused", () => {
    for (const raw of ["a@b", "www.pune", "http pune", "HTTP", "call 9876543"]) {
      expect(suggestableText(raw)).toBeNull();
    }
    expect(suggestableText("Sector 123456")).toBe("Sector 123456");
  });
  it("AT4: control characters are refused", () => {
    for (const raw of ["Pu\u0000ne", "Pu\u0007ne", "Pu\nne"]) expect(suggestableText(raw)).toBeNull();
  });
});

describe("fillTextFor", () => {
  it("AT10: main plus secondary when it fits", () => {
    expect(fillTextFor({ main: "Koregaon Park", secondary: "Pune, Maharashtra, India" }))
      .toBe("Koregaon Park, Pune, Maharashtra, India");
  });
  it("no secondary", () => {
    expect(fillTextFor({ main: "Pune", secondary: null })).toBe("Pune");
    expect(fillTextFor({ main: "Pune", secondary: "" })).toBe("Pune");
  });
  it("AT11: 70-char full text falls back to main", () => {
    const main = "m".repeat(20);
    expect(fillTextFor({ main, secondary: "s".repeat(48) })).toBe(main);
  });
  it("AT11: main over 60 -> null", () => {
    expect(fillTextFor({ main: "a".repeat(61), secondary: null })).toBeNull();
  });
  it("full text that fails parseArea falls back to main", () => {
    expect(fillTextFor({ main: "Pune", secondary: "Tower 1234567" })).toBe("Pune");
  });
  it("main with surrounding spaces -> null", () => {
    expect(fillTextFor({ main: " Pune", secondary: null })).toBeNull();
  });
});

describe("filterPredictions", () => {
  it("AT5: only area types pass", () => {
    const hood = p({ types: ["neighborhood", "political", "geocode"], placeId: "N1" });
    const out = filterPredictions([
      p({ types: ["street_address", "geocode"], placeId: "A1" }),
      p({ types: ["restaurant", "food", "point_of_interest", "establishment"], placeId: "A2" }),
      p({ types: ["postal_code", "geocode"], placeId: "A3" }),
      p({ types: ["plus_code"], placeId: "A4" }),
      p({ types: ["route", "geocode"], placeId: "A5" }),
      hood,
    ]);
    expect(out).toEqual([{ main: hood.main, secondary: hood.secondary, placeId: "N1" }]);
  });
  it("AT5: a precise type wins over an accepted one", () => {
    expect(filterPredictions([p({ types: ["locality", "establishment"] })])).toEqual([]);
  });
  it("R3: a type that's neither accepted nor precise is dropped", () => {
    expect(filterPredictions([
      p({ types: ["country", "political"] }),
      p({ types: ["administrative_area_level_1", "political"] }),
    ])).toEqual([]);
  });
  it("AT6: 9 predictions -> first 5, Google order", () => {
    const raw = Array.from({ length: 9 }, (_, i) => p({ placeId: `P${i + 1}` }));
    expect(filterPredictions(raw).map((s) => s.placeId)).toEqual(["P1", "P2", "P3", "P4", "P5"]);
  });
  it("AT6: filtering happens before the cap", () => {
    const bad = (id: string) => p({ placeId: id, types: ["restaurant", "establishment"] });
    const raw = [p({ placeId: "P1" }), bad("R1"), bad("R2"), bad("R3"),
      ...[2, 3, 4, 5, 6, 7].map((i) => p({ placeId: `P${i}` }))];
    expect(filterPredictions(raw).map((s) => s.placeId)).toEqual(["P1", "P2", "P3", "P4", "P5"]);
  });
  it("AT6: exactly three keys", () => {
    const result = filterPredictions([p()]);
    expect(Object.keys(result[0]).sort()).toEqual(["main", "placeId", "secondary"]);
  });
  it("R2: text unedited", () => {
    const out = filterPredictions([p({ main: "koregaon PARK", secondary: "Pune,  India" })]);
    expect(out[0].main).toBe("koregaon PARK");
    expect(out[0].secondary).toBe("Pune,  India");
  });
  it("empty secondary becomes null", () => {
    expect(filterPredictions([p({ secondary: "" })])[0].secondary).toBeNull();
    expect(filterPredictions([p({ secondary: null })])[0].secondary).toBeNull();
  });
  it("AT11: main over 60 is dropped", () => {
    expect(filterPredictions([p({ main: "a".repeat(61) })])).toEqual([]);
  });
  it("drops a bad placeId", () => {
    for (const placeId of ["bad id", "", "x".repeat(301)]) {
      expect(filterPredictions([p({ placeId })])).toEqual([]);
    }
  });
  it("drops null or empty main", () => {
    expect(filterPredictions([p({ main: null }), p({ main: "" })])).toEqual([]);
  });
  it("drops duplicate placeIds, keeps the first", () => {
    const out = filterPredictions([p({ main: "First" }), p({ main: "Second" })]);
    expect(out.map((s) => s.main)).toEqual(["First"]);
  });
  it("drops when fillTextFor is null", () => {
    expect(filterPredictions([p({ main: " Pune", secondary: null })])).toEqual([]);
  });
  it("empty input -> []", () => {
    expect(filterPredictions([])).toEqual([]);
  });
});

describe("announceCount", () => {
  it("AT21: counts", () => {
    expect(announceCount(0)).toBe("No suggestions");
    expect(announceCount(1)).toBe("1 suggestion available");
    expect(announceCount(5)).toBe("5 suggestions available");
  });
});

describe("SuggestReplySchema", () => {
  const s = { main: "Pune", secondary: null, placeId: "ChIJ1" };
  it("accepts a valid reply", () => {
    expect(SuggestReplySchema.safeParse({ suggestions: [] }).success).toBe(true);
    expect(SuggestReplySchema.safeParse({ suggestions: Array(5).fill(s) }).success).toBe(true);
    expect(SuggestReplySchema.safeParse({ suggestions: [], unavailable: true }).success).toBe(true);
  });
  it("rejects extra keys and bad values", () => {
    const bad = [
      { suggestions: [{ ...s, types: [] }] },
      { suggestions: [], lat: 1 },
      { suggestions: [], unavailable: false },
      { suggestions: Array(6).fill(s) },
      { suggestions: [{ ...s, placeId: "bad id" }] },
    ];
    for (const r of bad) expect(SuggestReplySchema.safeParse(r).success).toBe(false);
  });
});
