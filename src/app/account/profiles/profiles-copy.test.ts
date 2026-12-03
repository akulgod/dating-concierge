import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string): string => readFileSync(new URL(p, import.meta.url), "utf8");
const page = read("./page.tsx");
const view = read("./profiles-view.tsx");
const list = read("./profiles-list.tsx");
const failed = read("./load-failed.tsx");
const editor = read("./profile-editor.tsx");
const interestsForm = read("../interests/interests-form.tsx");
const both = [list, editor];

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
      "<ProfilesView profiles={v.profiles} asks={v.asks} />",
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

  it("tiles match My interests", () => {
    const tiles = [...interestsForm.matchAll(/\{ id: "(\w+)", emoji: "([^"]+)", label: "([^"]+)" \}/g)];
    expect(tiles).toHaveLength(6);
    const wanted = tiles.map((m) => `id: "${m[1]}", emoji: "${m[2]}", label: "${m[3]}"`);
    let at = -1;
    for (const w of wanted) {
      const next = editor.indexOf(w);
      expect(next).toBeGreaterThan(at);
      at = next;
    }
  });

  it("editor copy", () => {
    for (const s of [
      'label="Name"',
      'help="A first name or nickname is enough."',
      '"Save"',
      '"Saving…"',
      "Cancel",
      "Use 1 to 30 letters. No emails, links or phone numbers.",
      "You already have a friend called that.",
      "You already have a group called that.",
      "Pick at least one.",
      "You can save up to 20 friends.",
      "You can save up to 10 groups.",
      "That didn't save. Try again.",
      'name="interest"',
      'name="id"',
      'name="kind"',
      'role="group"',
      'aria-label="Interests"',
    ]) {
      expect(editor).toContain(s);
    }
  });

  it("delete confirmation", () => {
    for (const s of ["Delete ${row.name}? This can't be undone.", '<DangerButton type="submit">', "Cancel", 'name="id"']) {
      expect(list).toContain(s);
    }
    expect(list.split("<DangerButton").length - 1).toBe(1);
  });

  it("notices", () => {
    for (const s of ['role="status"', 'aria-live="polite"', '"Saved."', '"Deleted."', 'notice === "failed" &&']) {
      expect(list).toContain(s);
    }
    expect(list.split('"Saved."').length - 1).toBe(1);
  });

  it("add buttons", () => {
    expect(list).toContain("Add a friend");
    expect(list).toContain("Add a group");
  });

  it("ref guards", () => {
    for (const f of both) {
      expect(f).toContain("useRef(false)");
      expect(f).toContain("guardSubmit(");
      expect(f).toContain("if (!pending) busy.current = false;");
    }
    expect(editor.split("disabled={pending}").length - 1).toBeGreaterThanOrEqual(2);
  });

  it("redirects still happen", () => {
    for (const f of both) expect(f).toContain("unstable_rethrow(err);");
  });

  it("no URL, history or storage", () => {
    for (const f of both) {
      for (const bad of ["useRouter", "router.", "history.", "location.", "localStorage", "sessionStorage", "document.title", "searchParams", "console.", "dangerouslySetInnerHTML"]) {
        expect(f).not.toContain(bad);
      }
    }
  });
});
