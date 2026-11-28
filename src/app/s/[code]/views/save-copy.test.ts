import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(join(__dirname, f), "utf8");
const count = (s: string, needle: string) => s.split(needle).length - 1;
const TAG = "<SaveButton code={code} />";

describe("save button copy and placement", () => {
  it("the button says Save to My Plans and nothing about accounts", () => {
    const src = read("save-button.tsx");
    expect(src.startsWith('"use client"')).toBe(true);
    for (const s of [
      "Save to My Plans",
      "Too many tries. Try again in a while.",
      "Something went wrong. Try again?",
      "window.location.assign(SAVE_HANDOFF_PATH)",
      "router.refresh()",
      "useRef",
    ]) {
      expect(src).toContain(s);
    }
    const lower = src.toLowerCase();
    expect(lower).not.toContain("account");
    expect(lower).not.toContain("sign in");
  });

  it("it shows on share, done, places waiting and results", () => {
    expect(count(read("share.tsx"), TAG)).toBe(1);
    expect(count(read("waiting.tsx"), TAG)).toBe(3);
    expect(count(read("waiting-pool.tsx"), TAG)).toBe(3);
    expect(count(read("results.tsx"), TAG)).toBe(2);
  });

  it("it shows nowhere else", () => {
    for (const f of [
      "join.tsx",
      "picks.tsx",
      "picks-form.tsx",
      "waiting-picks.tsx",
      "swipe.tsx",
      "swipe-deck.tsx",
      "dead-end.tsx",
      "../page.tsx",
    ]) {
      expect(read(f)).not.toContain("SaveButton");
    }
  });

  it("it is the same for everyone", () => {
    expect(read("save-button.tsx")).toContain("{ code }: { code: string }");
    for (const f of ["share.tsx", "waiting.tsx", "waiting-pool.tsx", "results.tsx"]) {
      expect(read(f)).not.toMatch(/<SaveButton (?!code=\{code\} \/>)/);
    }
  });
});
