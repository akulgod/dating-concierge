import { createCipheriv, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { openPhotoToken, PHOTO_TOKEN_MAX, photoTokenKey, sealPhotoToken, type PhotoTokenPayload } from "./photo-token";

const K = photoTokenKey("k1");
const K2 = photoTokenKey("k2");
const S = "11111111-1111-4111-8111-111111111111";
const C = "22222222-2222-4222-8222-222222222222";
const P: PhotoTokenPayload = { sessionId: S, cardId: C, size: "card", ref: "places/ChIJabc/photos/ph1" };

// Test-only: seal arbitrary JSON with the same cipher and layout as sealPhotoToken.
function sealJson(key: Buffer, value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, ct, cipher.getAuthTag()]).toString("base64url");
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const flip = (t: string, i: number) => {
  const c = ALPHABET[(ALPHABET.indexOf(t[i]) + 1) % ALPHABET.length];
  return t.slice(0, i) + c + t.slice(i + 1);
};

describe("photo token", () => {
  it("AT34: round trip", () => {
    expect(openPhotoToken(K, sealPhotoToken(K, P))).toEqual(P);
    const avatar: PhotoTokenPayload = { ...P, size: "avatar", ref: "https://lh3.googleusercontent.com/a-/x=s64" };
    expect(openPhotoToken(K, sealPhotoToken(K, avatar))).toEqual(avatar);
  });

  it("tokens differ each time", () => {
    const a = sealPhotoToken(K, P);
    const b = sealPhotoToken(K, P);
    expect(a).not.toBe(b);
    expect(openPhotoToken(K, a)).toEqual(P);
    expect(openPhotoToken(K, b)).toEqual(P);
  });

  it("AT34: tampering fails", () => {
    const t = sealPhotoToken(K, P);
    for (let i = 0; i < t.length; i++) {
      const f = flip(t, i);
      // The last character may carry unused base64url bits; skip a flip that decodes to the same bytes.
      if (Buffer.from(f, "base64url").equals(Buffer.from(t, "base64url"))) continue;
      expect(openPhotoToken(K, f)).toBeNull();
    }
    expect(openPhotoToken(K, t.slice(0, -1))).toBeNull();
    expect(openPhotoToken(K, t + "A")).toBeNull();
    expect(openPhotoToken(K2, t)).toBeNull();
  });

  it("AT33/R26: the token hides the ref", () => {
    const t = sealPhotoToken(K, P);
    for (const s of ["places/", "ChIJabc", "googleusercontent", S, C]) expect(t).not.toContain(s);
    expect(t).toMatch(/^[A-Za-z0-9_-]+$/);
    const avatar = sealPhotoToken(K, { ...P, size: "avatar", ref: "https://lh3.googleusercontent.com/a-/x=s64" });
    expect(avatar).not.toContain("googleusercontent");

    const long: PhotoTokenPayload = { ...P, ref: "places/ChIJabc/photos/" + "x".repeat(1100 - 22) };
    expect(long.ref).toHaveLength(1100);
    const lt = sealPhotoToken(K, long);
    expect(lt.length).toBeLessThanOrEqual(PHOTO_TOKEN_MAX);
    expect(openPhotoToken(K, lt)).toEqual(long);
  });

  it("rejects bad input", () => {
    const raw = { s: S, c: C, z: "card", r: "places/ChIJabc/photos/ph1" };
    const bad = [
      "",
      "%%%",
      "A".repeat(2049),
      "AAAA",
      sealJson(K, { ...raw, z: "big" }),
      sealJson(K, { ...raw, extra: 1 }),
      sealJson(K, { ...raw, r: "x".repeat(1101) }),
      sealJson(K, { ...raw, r: "" }),
      sealJson(K, { ...raw, s: "not-a-uuid" }),
      sealJson(K, "just a string"),
    ];
    for (const b of bad) {
      expect(() => openPhotoToken(K, b)).not.toThrow();
      expect(openPhotoToken(K, b)).toBeNull();
    }
    // Sanity: the helper itself produces tokens that open.
    expect(openPhotoToken(K, sealJson(K, raw))).toEqual(P);
  });
});
