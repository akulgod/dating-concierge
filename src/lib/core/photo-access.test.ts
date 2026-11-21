import { describe, expect, it } from "vitest";
import { canServePhoto, type PhotoGate } from "./photo-access";

const S = "11111111-1111-4111-8111-111111111111";
const C = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
const AVATAR = "https://lh3.googleusercontent.com/a-/x=s64";

const base: PhotoGate = {
  now: new Date("2026-11-16T12:00:00Z"),
  expiresAt: new Date("2026-11-20T12:00:00Z"),
  poolStatus: "built",
  isParticipant: true,
  sessionId: S,
  cardId: C,
  card: { placeId: "ChIJabc" },
  token: { sessionId: S, cardId: C, size: "card", ref: "places/ChIJabc/photos/ph1" },
};
const withToken = (t: Partial<NonNullable<PhotoGate["token"]>>): PhotoGate => ({
  ...base,
  token: { ...base.token!, ...t },
});

describe("canServePhoto", () => {
  it("AT34: participant, built, own card, own photo", () => {
    expect(canServePhoto(base)).toBe(true);
    expect(canServePhoto(withToken({ size: "row" }))).toBe(true);
    expect(canServePhoto(withToken({ size: "avatar", ref: AVATAR }))).toBe(true);
  });

  it("AT34/AT8: visitor", () => {
    expect(canServePhoto({ ...base, isParticipant: false })).toBe(false);
  });

  it("AT34: other session's card", () => {
    expect(canServePhoto({ ...base, card: null })).toBe(false);
  });

  it("AT34: token for another session or another card", () => {
    expect(canServePhoto(withToken({ sessionId: OTHER }))).toBe(false);
    expect(canServePhoto(withToken({ cardId: OTHER }))).toBe(false);
  });

  it("AT34: before the pool is built", () => {
    for (const poolStatus of ["pending", "fallback", null]) {
      expect(canServePhoto({ ...base, poolStatus })).toBe(false);
    }
  });

  it("AT44: expired", () => {
    expect(canServePhoto({ ...base, now: base.expiresAt })).toBe(false);
    expect(canServePhoto({ ...base, now: new Date(base.expiresAt.getTime() + 1) })).toBe(false);
  });

  it("AT34: a photo of a place not in the pool", () => {
    expect(canServePhoto(withToken({ ref: "places/ChIJother/photos/ph1" }))).toBe(false);
    expect(canServePhoto(withToken({ ref: "places/ChIJabcd/photos/ph1" }))).toBe(false);
    expect(canServePhoto(withToken({ ref: "places/ChIJabc/photos/ph1/../../x" }))).toBe(false);
    const prefix = "places/ChIJabc/photos/";
    expect(canServePhoto(withToken({ ref: prefix + "p".repeat(1001 - prefix.length) }))).toBe(false);
    expect(canServePhoto(withToken({ ref: prefix + "p".repeat(1000 - prefix.length) }))).toBe(true);
  });

  it("AT34: any other image", () => {
    for (const ref of [
      "https://evil.com/a.png",
      "http://lh3.googleusercontent.com/a",
      "https://lh3.googleusercontent.com.evil.com/a",
      "https://lh3.googleusercontent.com@evil.com/a",
    ]) {
      expect(canServePhoto(withToken({ size: "avatar", ref }))).toBe(false);
    }
    expect(canServePhoto(withToken({ size: "card", ref: AVATAR }))).toBe(false);
    expect(canServePhoto(withToken({ size: "row", ref: AVATAR }))).toBe(false);
    expect(canServePhoto(withToken({ size: "avatar", ref: "places/ChIJabc/photos/ph1" }))).toBe(false);
  });

  it("no token", () => {
    expect(canServePhoto({ ...base, token: null })).toBe(false);
  });
});
