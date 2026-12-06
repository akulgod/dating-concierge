import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  FRIEND_LINK_DAYS,
  FRIEND_LINK_TAPS_PER_HOUR,
  FRIEND_SHARE_TEXT,
  WAITING_ASKS_MAX,
  friendLinkPath,
  parseFriendPicks,
  savedMessage,
  untilText,
} from "./profile-links";

describe("profile links", () => {
  it("fixed values", () => {
    expect(FRIEND_LINK_DAYS).toBe(30);
    expect(FRIEND_LINK_TAPS_PER_HOUR).toBe(10);
    expect(WAITING_ASKS_MAX).toBe(5);
    expect(friendLinkPath("AbC123xyz789")).toBe("/f/AbC123xyz789");
    expect(FRIEND_SHARE_TEXT).toBe("What do you enjoy doing? Tap a few things so I can plan stuff we'll both like:");
  });

  it("parseFriendPicks", () => {
    expect(parseFriendPicks([])).toBe("missing");
    expect(parseFriendPicks(["eat", "games", "parks", "coffee", "museums", "drinks", "eat"])).toBeNull();
    expect(parseFriendPicks(["eat", "eat"])).toBeNull();
    expect(parseFriendPicks(["bowling"])).toBeNull();
    expect(parseFriendPicks([1])).toBeNull();
    expect(parseFriendPicks(["games", "eat"])).toEqual(["eat", "games"]);
  });

  it("untilText", () => {
    expect(untilText("2027-01-02T10:00:00Z", "UTC")).toBe("2 January");
    expect(untilText("2027-01-01T23:30:00Z", "Pacific/Auckland")).toBe("2 January");
    expect(savedMessage("2027-01-02T10:00:00Z", "UTC")).toBe(
      "Thanks, your picks are saved. You can change them with this link until 2 January.",
    );
  });

  it("is client-safe", () => {
    const src = readFileSync(new URL("./profile-links.ts", import.meta.url), "utf8");
    for (const bad of ["node:", "./token", "./random", "./account"]) expect(src).not.toContain(bad);
  });
});
