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

const list = read("./profiles-list.tsx");
const row = read("./link-row.tsx");
const actions = read("./link-actions.ts");
const planner = read("./friends-planner.tsx");

describe("link rows on Friends & groups", () => {
  it("AT4 the planner never gets asks", () => {
    const el = list.slice(list.indexOf("<FriendsPlanner"), list.indexOf("/>", list.indexOf("<FriendsPlanner")));
    expect(el).toContain("profiles={profiles}");
    expect(el).not.toContain("asks");
    expect(planner).not.toContain("asks");
    expect(planner).not.toContain("AskRow");
  });

  it("AT29 Ask a friend only in list mode", () => {
    expect(list.split("<AskFriend").length - 1).toBe(1);
    expect(list.indexOf("<AskFriend")).toBeGreaterThan(list.indexOf('if (plan.mode !== "list")'));
  });

  it("AT9 the plans line", () => {
    expect(list).toContain("hasLinkRows(");
    expect(list.replace(/&apos;/g, "'")).toContain(
      "When a friend changes their picks, your next plan uses them. Plans you've already made don't change.",
    );
  });

  it("AT5 link rows can't edit interests", () => {
    expect(row.startsWith('"use client"')).toBe(true);
    for (const s of ["New link", "Stop link", "Rename", "Delete", "linkRowAction", "LINK_ROW_FIELDS"]) expect(row).toContain(s);
    for (const s of ["PickTile", "interest", "saveProfile", "Edit"]) expect(row).not.toContain(s);
  });

  it("AT1 waiting row line", () => {
    expect(list).toContain("askLine(");
    expect(list).toContain("friendItems(");
  });

  it("link actions are two async functions", () => {
    expect(actions.startsWith('"use server"')).toBe(true);
    expect(actions.split("\n").filter((l) => l.startsWith("export "))).toHaveLength(2);
    expect(actions).toContain("export async function askFriendAction(");
    expect(actions).toContain("export async function linkRowAction(");
    expect(actions.split('if (r.kind === "signed_out") redirect(PROFILES_PATH);').length - 1).toBe(2);
    for (const s of ['formData.get("', "user_id", "userId", "console.", "cookies("]) expect(actions).not.toContain(s);
  });

  it("the code never reaches a URL", () => {
    for (const src of [row, ask, panel, list]) {
      for (const s of ["router", "history.", "document.title", "searchParams"]) expect(src).not.toContain(s);
    }
  });
});
