import { describe, expect, it } from "vitest";
import { generateToken, hashToken, isWellFormedToken } from "./token";

describe("participant token", () => {
  it("generates distinct, well-formed tokens", () => {
    const tokens = new Set(Array.from({ length: 1000 }, generateToken));
    expect(tokens.size).toBe(1000);
    for (const t of tokens) expect(isWellFormedToken(t)).toBe(true);
  });

  it("hashes to 64 lowercase hex chars (participants.token_hash constraint)", () => {
    expect(hashToken(generateToken())).toMatch(/^[0-9a-f]{64}$/);
  });

  it("hash is SHA-256 of the token", () => {
    expect(hashToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("rejects malformed cookie values", () => {
    expect(isWellFormedToken("")).toBe(false);
    expect(isWellFormedToken("x".repeat(44))).toBe(false);
    expect(isWellFormedToken("a".repeat(42) + "=")).toBe(false);
  });
});
