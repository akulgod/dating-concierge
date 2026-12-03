import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string): string => readFileSync(new URL(p, import.meta.url), "utf8");
const share = read("../../s/[code]/views/share-controls.tsx");
const panel = read("./link-share.tsx");
const ask = read("./ask-friend.tsx");

describe("friend links: ask and link panel", () => {
  it("ShareControls defaults unchanged", () => {
    expect(share).toContain("path ?? `/s/${code}`");
    expect(share).toContain('shareText ?? "Help me decide what we should do"');
    expect(share).not.toContain("/f/");
    expect(share.toLowerCase()).not.toContain("account");
  });

  it("AT1 the link panel", () => {
    expect(panel.startsWith('"use client"')).toBe(true);
    for (const s of [
      "Send this link to ${name}. It works for 30 days.",
      "friendLinkPath(code)",
      "FRIEND_SHARE_TEXT",
      "showStart={false}",
      ">Done<",
    ]) {
      expect(panel).toContain(s);
    }
  });

  it("AT1 the ask form copy", () => {
    expect(ask.startsWith('"use client"')).toBe(true);
    for (const s of [
      "Ask a friend",
      "Who are you asking?",
      "A first name or nickname is enough. They won't see it.",
      "Get the link",
      "Cancel",
      "Use 1 to 30 letters. No emails, links or phone numbers.",
      "You already have a friend called that.",
      "You can save up to 20 friends.",
      "You can have 5 friends waiting at a time.",
      "That didn't save. Try again.",
      "askFriendAction",
      "unstable_rethrow(err)",
      "guardSubmit",
    ]) {
      expect(ask).toContain(s);
    }
  });

  it("AT1 the code stays in memory", () => {
    for (const src of [panel, ask]) {
      for (const s of ["router", "history.", "document.title", "localStorage", "sessionStorage", "console.", "searchParams", "location."]) {
        expect(src).not.toContain(s);
      }
    }
  });

  it("AT3 the waiting-limit copy is the spec's", () => {
    expect(ask).toContain('"You can have 5 friends waiting at a time."');
  });
});
