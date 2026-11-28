import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const moved = read("src/app/s/[code]/views/moved.tsx");
const page = read("src/app/s/[code]/page.tsx");
const sessionView = read("src/lib/session-view.ts");

function filesUnder(dir: string): string[] {
  const full = join(process.cwd(), dir);
  let st;
  try {
    st = statSync(full);
  } catch {
    return [];
  }
  if (st.isFile()) return [dir];
  return readdirSync(full).flatMap((n) => filesUnder(`${dir}/${n}`));
}

describe("moved screen copy", () => {
  it("the moved screen says only the line and Start a plan", () => {
    for (const s of [
      "This plan is now open on another phone or browser.",
      "Start a plan",
      'href="/"',
      "prefetch={false}",
      "{occasion.emoji} {occasion.label}",
      "This browser already has its own place in this plan.",
    ]) {
      expect(moved).toContain(s);
    }
  });

  it("it shows nothing else", () => {
    for (const s of [
      "joinSession", "<form", "ShareControls", "SaveButton", "SummaryLine", "GroupProgress",
      "RefreshPoller", "NudgeButton", "PlaceCard", "Ideas around",
    ]) {
      expect(moved).not.toContain(s);
    }
    const lower = moved.toLowerCase();
    for (const s of ["account", "sign in", "my plans", "join"]) expect(lower).not.toContain(s);
  });

  it("the page renders it with the occasion only", () => {
    expect(page).toContain('case "moved":');
    expect(page).toContain("<MovedView occasion={");
    const m = page.match(/<MovedView([^>]*)\/>/);
    expect(m).not.toBeNull();
    expect(m![1].match(/\w+=\{/g)).toEqual(["occasion={"]);
    expect(page).toContain("OWN_SEAT_VALUE");
    expect(page).toContain("state.caller !== null");
  });

  it("the marker is read only for a browser with no current seat", () => {
    expect(sessionView.split("isMovedToken(").length - 1).toBe(1);
    expect(sessionView.indexOf("caller === null && tokenHash !== null")).toBeGreaterThan(-1);
    expect(sessionView.indexOf("caller === null && tokenHash !== null")).toBeLessThan(sessionView.indexOf("isMovedToken("));
  });

  it("the marker lives in session code", () => {
    expect(read("src/lib/db/sessions.ts")).toContain("moved_tokens");
    const dirs = ["src/app/account", "src/lib/auth", "src/lib/db/my-plans.ts"];
    const files = dirs.flatMap(filesUnder);
    for (const f of readdirSync(join(process.cwd(), "src/lib/flows")).filter((n) => n.startsWith("my-plans"))) {
      files.push(`src/lib/flows/${f}`);
    }
    for (const f of files) expect(read(f), f).not.toContain("moved_tokens");
  });
});
