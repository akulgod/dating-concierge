import { describe, expect, it } from "vitest";
import { checkSwipe, isComplete } from "./swipe";
import { SwipeInputSchema } from "./swipe-input";

const deck = ["a", "b", "c"];
const open = { finishedAt: null };
const done = { finishedAt: new Date() };

describe("checkSwipe", () => {
  it("allows an unswiped deck card", () => expect(checkSwipe(open, deck, "b")).toBe("ok"));
  it("rejects any swipe once finished (AT11)", () => expect(checkSwipe(done, deck, "b")).toBe("finished"));
  it("rejects a card outside the deck", () => expect(checkSwipe(open, deck, "z")).toBe("not_in_deck"));
  it("finished wins over not_in_deck", () => expect(checkSwipe(done, deck, "z")).toBe("finished"));
});

describe("isComplete", () => {
  it("is false when one card is left", () => expect(isComplete(deck, ["a", "b"])).toBe(false));
  it("is true when all are swiped, in any order", () => expect(isComplete(deck, ["c", "a", "b"])).toBe(true));
  it("ignores ids outside the deck", () => expect(isComplete(deck, ["a", "b", "z"])).toBe(false));
});

describe("SwipeInputSchema", () => {
  const good = { code: "abcdefghij12", activityId: "123e4567-e89b-42d3-a456-426614174000", liked: true };
  it("accepts valid input", () => expect(SwipeInputSchema.safeParse(good).success).toBe(true));
  it("rejects a bad code", () => expect(SwipeInputSchema.safeParse({ ...good, code: "x!" }).success).toBe(false));
  it("rejects a non-uuid activityId", () =>
    expect(SwipeInputSchema.safeParse({ ...good, activityId: "nope" }).success).toBe(false));
  it("rejects a non-boolean liked", () => {
    expect(SwipeInputSchema.safeParse({ ...good, liked: "true" }).success).toBe(false);
    expect(SwipeInputSchema.safeParse({ ...good, liked: 1 }).success).toBe(false);
  });
});
