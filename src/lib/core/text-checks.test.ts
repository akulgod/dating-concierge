import { describe, expect, it } from "vitest";
import { acceptQuery, isContactLike, keepableFreeText, parseArea } from "./text-checks";

describe("text checks", () => {
  it("AT2: parseArea", () => {
    for (const raw of ["", "   "]) expect(parseArea(raw)).toEqual({ ok: false, error: "empty" });
    const invalid = ["P", "a".repeat(61), "a@b.com", "http://x", "www.x.in", "call 9876543210", "Pune\u0007", "Pu\nne", 42, null, "a".repeat(2001)];
    for (const raw of invalid) expect(parseArea(raw)).toEqual({ ok: false, error: "invalid" });
    expect(parseArea("Go")).toEqual({ ok: true, area: "Go" });
    expect(parseArea("a".repeat(60)).ok).toBe(true);
    expect(parseArea("  Koregaon Park, Pune  ")).toEqual({ ok: true, area: "Koregaon Park, Pune" });
  });
  it("isContactLike", () => {
    for (const t of ["x@y", "HTTP", "WWW.site", "1234567", "٠١٢٣٤٥٦"]) expect(isContactLike(t)).toBe(true);
    for (const t of ["123456", "98765 43210", "Koregaon Park"]) expect(isContactLike(t)).toBe(false);
  });
  it("AT12: keepableFreeText", () => {
    for (const t of ["call me 9876543210", "me@x.com", "see www.x.in", "   ", null]) expect(keepableFreeText(t)).toBeNull();
    expect(keepableFreeText("  Japanese food, somewhere cosy ")).toBe("Japanese food, somewhere cosy");
  });
  it("AT52: acceptQuery accepts", () => {
    for (const q of ["japanese restaurant", "bar", "abcdefgh ".repeat(4).trim().slice(0, 40), "Café Mocha's & co", "rooftop bar, terrace", "ラーメン 店"])
      expect(acceptQuery(q)).toBe(q);
    expect(acceptQuery("  ramen  ")).toBe("ramen");
  });
  it("AT52: acceptQuery rejects", () => {
    for (const q of ["", "ab", "a".repeat(41), "a b c d e f g", "call 9876543210", "me@x.com", "www.x.in", "http x", "ramen\nbar", "ramen <b>", 42])
      expect(acceptQuery(q)).toBeNull();
  });
});
