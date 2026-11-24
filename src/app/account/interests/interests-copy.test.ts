import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { INTEREST_IDS } from "@/lib/core/interests";

const read = (f: string) => readFileSync(join(__dirname, f), "utf8");
const picks = readFileSync(join(__dirname, "../../s/[code]/views/picks-form.tsx"), "utf8");
const form = read("interests-form.tsx");
const view = read("interests-view.tsx");
const page = read("page.tsx");
const failed = read("load-failed.tsx");

const TILES = [
  ["eat", "🍜", "Eat"],
  ["drinks", "🍸", "Drinks"],
  ["coffee", "☕", "Coffee"],
  ["games", "🎳", "Games"],
  ["parks", "🌳", "Parks"],
  ["museums", "🖼️", "Museums"],
] as const;

describe("my interests screen", () => {
  it("AT1: six tiles match the picks screen", () => {
    let last = -1;
    for (const [id, emoji, label] of TILES) {
      const s = `id: "${id}", emoji: "${emoji}", label: "${label}"`;
      expect(form).toContain(s);
      expect(picks).toContain(s);
      expect(form.indexOf(s)).toBeGreaterThan(last);
      last = form.indexOf(s);
    }
    expect(TILES.map((t) => t[0])).toEqual([...INTEREST_IDS]);
  });

  it("AT1/R6: no text input", () => {
    for (const src of [form, view])
      for (const b of ["TextInput", "TextField", "<textarea", 'type="text"', "contentEditable"]) expect(src).not.toContain(b);
    for (const m of form.matchAll(/<input\s+([^>]*)/g)) expect(m[1]).toContain('type="hidden"');
  });

  it("AT6: tiles are PickTile buttons", () => {
    expect(form).toContain('from "@/app/s/[code]/views/pick-tile"');
    expect(form).toContain("<PickTile");
    const p = readFileSync(join(__dirname, "../../s/[code]/views/pick-tile.tsx"), "utf8");
    expect(p).toContain("aria-pressed={selected}");
    expect(p).toContain('type="button"');
  });

  it("copy", () => {
    for (const t of ['title="My interests"', "Tap what you're into. We'll use it for quick plans later.", "Back to your account", 'href="/account"', "prefetch={false}"])
      expect(view).toContain(t);
    for (const t of ['"Save"', '"Saving…"', '"Saved."', '"Interests cleared."', "Couldn't save. Please try again.", 'role="status"', 'role="alert"'])
      expect(form).toContain(t);
    expect(page).toContain("My interests · Swipe it out");
  });

  it("AT13/AT17: failure copy only for failed", () => {
    expect(form).toContain('notice === "failed" &&');
    expect(form).toContain('notice === "saved" ? "Saved."');
    expect(form.split('"Saved."').length - 1).toBe(1);
  });

  it("AT15: ref guard and disabled tiles", () => {
    for (const t of ["const busy = useRef(false);", "guardSubmit(busy, e)", "<form action={formAction} onSubmit={guard}"]) expect(form).toContain(t);
    expect(form).toMatch(/if \(!pending\) busy\.current = false;/);
    expect(form.split("disabled={pending}").length - 1).toBeGreaterThanOrEqual(2);
  });

  it("R13: the screen shows what was stored", () => {
    expect(form).toContain('if (r.kind === "saved") setSelected(new Set(r.selected));');
    expect(form).toContain('if (r.kind === "cleared") setSelected(new Set());');
    expect(form).toMatch(/function toggle\([^)]*\) \{\s*if \(busy\.current\) return;\s*setDismissed\(state\)/);
  });

  it("review: a hidden page re-seeds from the stored set", () => {
    expect(form).toContain("useLayoutEffect(() => () => setGeneration((g) => g + 1), []);");
    expect(form).toContain("<Form key={generation} saved={saved} />");
  });

  it("review: a failed request shows the failure copy, redirects still happen", () => {
    expect(form).toContain('import { unstable_rethrow } from "next/navigation";');
    expect(form).toMatch(/catch \(err\) \{[\s\S]*?unstable_rethrow\(err\);\s*return \{ kind: "failed" \};/);
  });

  it("R2/R5: page views", () => {
    for (const t of ["loadInterestsView()", "<UnavailableView />", "<UnreachableView retryHref={INTERESTS_PATH} />", "<SignedOutView googleFailed={false} />", "<InterestsLoadFailedView />", "<InterestsView saved={v.selected} />", "<Suspense"])
      expect(page).toContain(t);
    expect(page).not.toContain("use cache");
  });

  it("P4: load-failed copy and retry", () => {
    for (const t of ["Couldn't load your interests right now. Please try again.", 'role="alert"', 'href="/account/interests"', "prefetch={false}", "Try again", "Back to your account"])
      expect(failed).toContain(t);
    for (const b of ["<form", "PickTile", "cookies", '"use client"', "Couldn't load your account"]) expect(failed).not.toContain(b);
  });

  it("AT18: reloads on restore", () => {
    expect(view).toContain("<ReloadOnRestore />");
  });

  it("client-safe imports", () => {
    expect(form.startsWith('"use client"')).toBe(true);
    for (const b of ['@/lib/core/account"', "@/lib/auth", "@/lib/db", "console.", "searchParams", "localStorage"]) expect(form).not.toContain(b);
  });
});
