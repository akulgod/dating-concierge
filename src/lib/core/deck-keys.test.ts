import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  isHeldEnter,
  isTypingTarget,
  LIKE_KEY,
  PASS_KEY,
  swipeForKey,
  type KeyPress,
  type KeyTarget,
} from "./deck-keys";

function press(key: string, extra: Partial<KeyPress> = {}): KeyPress {
  return {
    key,
    repeat: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...extra,
  };
}

describe("swipeForKey", () => {
  it("the arrows swipe", () => {
    expect(swipeForKey(press("ArrowRight"), null)).toBe("like");
    expect(swipeForKey(press("ArrowLeft"), null)).toBe("pass");
    expect(PASS_KEY).toBe("ArrowLeft");
    expect(LIKE_KEY).toBe("ArrowRight");
  });

  it("other keys never swipe", () => {
    for (const k of ["Enter", " ", "ArrowUp", "ArrowDown", "Right", "Left", "a", "Escape"]) {
      expect(swipeForKey(press(k), null)).toBeNull();
    }
  });

  it("a modifier blocks the swipe", () => {
    for (const m of ["altKey", "ctrlKey", "metaKey", "shiftKey"] as const) {
      for (const k of ["ArrowLeft", "ArrowRight"]) {
        expect(swipeForKey(press(k, { [m]: true }), null)).toBeNull();
      }
    }
    const all = { altKey: true, ctrlKey: true, metaKey: true, shiftKey: true };
    expect(swipeForKey(press("ArrowLeft", all), null)).toBeNull();
    expect(swipeForKey(press("ArrowRight", all), null)).toBeNull();
  });

  it("auto-repeat never swipes", () => {
    expect(swipeForKey(press("ArrowLeft", { repeat: true }), null)).toBeNull();
  });

  it("holding an arrow swipes once until released", () => {
    for (const k of ["ArrowLeft", "ArrowRight"]) {
      let count = 0;
      if (swipeForKey(press(k), null)) count++;
      for (let i = 0; i < 40; i++) {
        if (swipeForKey(press(k, { repeat: true }), null)) count++;
      }
      expect(count).toBe(1);
      if (swipeForKey(press(k), null)) count++;
      expect(count).toBe(2);
    }
  });

  it("typing targets never swipe", () => {
    const targets: KeyTarget[] = [
      { tagName: "INPUT" },
      { tagName: "input" },
      { tagName: "TEXTAREA" },
      { tagName: "SELECT" },
      { tagName: "DIV", isContentEditable: true },
    ];
    for (const t of targets) {
      expect(isTypingTarget(t)).toBe(true);
      expect(swipeForKey(press("ArrowLeft"), t)).toBeNull();
      expect(swipeForKey(press("ArrowRight"), t)).toBeNull();
    }
  });

  it("other targets still swipe", () => {
    const targets: KeyTarget[] = [
      { tagName: "BUTTON" },
      { tagName: "BODY" },
      { tagName: "DIV" },
      null,
      undefined,
    ];
    for (const t of targets) {
      expect(isTypingTarget(t)).toBe(false);
      expect(swipeForKey(press("ArrowRight"), t)).toBe("like");
    }
  });

  it("composition never swipes", () => {
    expect(swipeForKey(press("ArrowRight", { isComposing: true }), null)).toBeNull();
  });
});

describe("isHeldEnter", () => {
  it("only a repeated Enter is held", () => {
    expect(isHeldEnter({ key: "Enter", repeat: true })).toBe(true);
    expect(isHeldEnter({ key: "Enter", repeat: false })).toBe(false);
    expect(isHeldEnter({ key: " ", repeat: true })).toBe(false);
    expect(isHeldEnter({ key: "ArrowLeft", repeat: true })).toBe(false);
  });

  it("a held Enter activates once until released", () => {
    let count = 0;
    if (!isHeldEnter({ key: "Enter", repeat: false })) count++;
    for (let i = 0; i < 40; i++) {
      if (!isHeldEnter({ key: "Enter", repeat: true })) count++;
    }
    expect(count).toBe(1);
    if (!isHeldEnter({ key: "Enter", repeat: false })) count++;
    expect(count).toBe(2);
  });
});

describe("module source", () => {
  it("client-safe", () => {
    const src = readFileSync(new URL("./deck-keys.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/\bimport /);
    expect(src).not.toContain("window.");
    expect(src).not.toContain("document.");
    expect(src).not.toContain("node:");
  });
});
