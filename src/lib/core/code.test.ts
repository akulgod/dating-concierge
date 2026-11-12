import { describe, expect, it } from "vitest";
import { CODE_ALPHABET, CODE_LENGTH, generateCode, isValidCode } from "./code";

describe("generateCode", () => {
  it("AT3: 1,000 codes are unique, at least 10 chars, only [A-Za-z0-9]", () => {
    const codes = Array.from({ length: 1000 }, () => generateCode());
    expect(new Set(codes).size).toBe(1000);
    for (const code of codes) {
      expect(code.length).toBeGreaterThanOrEqual(10);
      expect(code).toMatch(/^[A-Za-z0-9]+$/);
    }
  });

  it("defaults to CODE_LENGTH and honours a custom length", () => {
    expect(generateCode()).toHaveLength(CODE_LENGTH);
    expect(generateCode(20)).toHaveLength(20);
  });

  it("uses the whole alphabet roughly evenly (no modulo bias)", () => {
    const counts = new Map<string, number>();
    const sample = generateCode(62_000);
    for (const ch of sample) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    expect(counts.size).toBe(CODE_ALPHABET.length);
    // Expected 1,000 each (sd ~31). Modulo bias would push 8 chars to ~1,240; ±150 catches that
    // while a false failure needs a ~4.8 sd outlier.
    for (const n of counts.values()) {
      expect(n).toBeGreaterThan(850);
      expect(n).toBeLessThan(1150);
    }
  });
});

describe("isValidCode", () => {
  it("accepts generated codes", () => {
    expect(isValidCode(generateCode())).toBe(true);
  });

  it.each(["", "short", "has-dash-123", "spaces in it", "a".repeat(65), "ÄÖÜäöüßxyz12"])(
    "rejects %j",
    (code) => {
      expect(isValidCode(code)).toBe(false);
    },
  );
});
