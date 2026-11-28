import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string): string => readFileSync(new URL(p, import.meta.url), "utf8");
const page = read("./page.tsx");
const view = read("./profiles-view.tsx");
const list = read("./profiles-list.tsx");
const failed = read("./load-failed.tsx");

describe("friends and groups: copy and page states", () => {
  it("title and sections", () => {
    expect(page).toContain("Friends & groups · Swipe it out");
    expect(view).toContain('title="Friends & groups"');
    expect(view).toContain("<ReloadOnRestore />");
    for (const s of ['"Friends"', '"Groups"', "No friends saved yet.", "No groups saved yet.", "profileLine(", "splitProfiles("]) {
      expect(list).toContain(s);
    }
  });

  it("page views", () => {
    for (const s of [
      "loadProfilesView()",
      "<UnavailableView />",
      "<UnreachableView retryHref={PROFILES_PATH} />",
      "<ProfilesLoadFailedView />",
      '<SignedOutView googleFailed={v.googleFailed} next="profiles"',
      "<ProfilesView profiles={v.profiles} />",
      "<Suspense",
    ]) {
      expect(page).toContain(s);
    }
    expect(page).not.toContain("use cache");
  });

  it("signed out shows no profile hint", () => {
    expect(page).toContain('extra="Sign in to save friends and groups."');
  });

  it("load-failed copy", () => {
    for (const s of [
      "Couldn't load your friends and groups right now. Please try again.",
      'role="alert"',
      'href="/account/profiles"',
      "prefetch={false}",
      "Try again",
      "Back to your account",
    ]) {
      expect(failed).toContain(s);
    }
    for (const bad of ['"use client"', "<form", "cookies"]) expect(failed).not.toContain(bad);
  });

  it("hidden page resets", () => {
    expect(list.startsWith('"use client"')).toBe(true);
    expect(list).toContain("useLayoutEffect(() => () => setGeneration((g) => g + 1), []);");
  });

  it("client-safe imports", () => {
    for (const bad of ["@/lib/auth", "@/lib/db", "@/lib/flows", "console.", "localStorage", "sessionStorage", "searchParams"]) {
      expect(list).not.toContain(bad);
    }
  });
});
