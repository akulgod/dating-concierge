import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const page = read("./page.tsx");
const form = read("./friend-link-form.tsx");
const gone = read("./link-gone.tsx");
const actions = read("./actions.ts");

describe("friend link page", () => {
  it("AT10 page shell", () => {
    for (const s of [
      "<Suspense",
      "robots: { index: false, follow: false }",
      "loadFriendLink(",
      "<FriendLinkForm code={code} />",
      "<LinkGone />",
      "This page didn&apos;t load. Try again in a moment.",
    ])
      expect(page).toContain(s);
    for (const s of ["use cache", "cookies(", "headers(", "searchParams", "@/app/shell", "AppNav", "@/lib/auth"])
      expect(page).not.toContain(s);
  });

  it("AT10 consent and controls", () => {
    expect(form.startsWith('"use client"')).toBe(true);
    for (const s of [
      "A friend wants to know what you enjoy",
      "Tap the things you like doing. The friend who sent this link will see your picks, under the name they saved for you, and use them to suggest plans.",
      "You don&apos;t need an account. You can change or remove your picks with this link while it works.",
      '"Save"',
      "Remove my answers",
      "Remove your answers? Your friend&apos;s list will no longer include them, and this link will stop working.",
      "DangerButton",
      "Cancel",
      "Your answers are removed.",
      "savedMessage(state.until)",
      "Pick at least one.",
      "Too many tries. Try again later.",
    ])
      expect(form).toContain(s);
  });

  it("AT12 nothing pre-selected", () => {
    expect(form).toContain("useState<Set<PlacesChipId>>(() => new Set())");
    expect(form).toContain("FriendLinkForm({ code }: { code: string })");
  });

  it("AT18 one dead-link screen", () => {
    expect(gone).toContain("This link doesn&apos;t work any more. Ask your friend for a new one.");
    expect(gone.match(/>[^<>{}]*[A-Za-z][^<>{}]*</g)).toHaveLength(1);
    expect(form).toContain('state.kind === "gone") return <LinkGone />');
  });

  it("the action", () => {
    expect(actions.startsWith('"use server"')).toBe(true);
    expect(actions.match(/^export /gm)).toHaveLength(1);
    expect(actions).toContain("export async function friendLinkAction(");
    expect(actions.match(/formData\.(get|getAll)\(/g)).toHaveLength(3);
    expect(actions.match(/formData\.(get|getAll)\(FRIEND_LINK_FIELDS\./g)).toHaveLength(3);
    for (const s of ["cookies", "headers", "redirect", "refresh", "revalidate", "console.", "@/lib/auth"])
      expect(actions).not.toContain(s);
  });

  it("no name, account or session", () => {
    for (const src of [page, form, gone, actions]) {
      expect(src).not.toContain("name:");
      for (const s of [
        "@/lib/core/account",
        "@/lib/session-view",
        "@/lib/participant",
        "@/app/s/[code]/actions",
        "@/app/actions",
      ])
        expect(src).not.toContain(s);
      for (const m of src.matchAll(/from "@\/app\/s\/\[code\]\/views\/([^"]+)"/g))
        expect(["ui", "pick-tile"]).toContain(m[1]);
    }
    expect(form.match(/account/gi)).toHaveLength(1);
    expect(form).toContain("You don&apos;t need an account.");
    for (const src of [page, gone, actions]) expect(src).not.toMatch(/account/i);
  });

  it("uses the Tide column, with its buttons in the bottom action group", () => {
    expect(page).toContain('from "@/app/screen-column"');
    expect(page).toContain("<main className={SCREEN_MAIN}>");
    expect(page).toContain("<div className={SCREEN_BODY}>");
    expect(page).not.toContain("max-w-sm");
    expect(page).not.toContain("justify-center");
    expect(form.split("<ScreenActions>").length - 1).toBe(2);
    const save = form.slice(form.lastIndexOf("<ScreenActions>"));
    expect(save.indexOf('{pending ? "Saving…" : "Save"}')).toBeGreaterThan(-1);
    expect(save.indexOf("Remove my answers")).toBeGreaterThan(save.indexOf('"Save"'));
    expect(save.indexOf("Remove my answers")).toBeLessThan(save.indexOf("</ScreenActions>"));
  });
});
