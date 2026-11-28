import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = join(process.cwd(), "src/app/account/plans");
const read = (f: string) => readFileSync(join(dir, f), "utf8");

describe("My Plans copy", () => {
  it("every copy string", () => {
    const s = read("plans-view.tsx");
    for (const t of [
      "Only you can see this list. Nobody in a plan can tell you saved it. After a plan ends, we keep its day, time and",
      "matches here until you remove it or delete your account.",
      "Saved to My Plans.",
      "Already in My Plans.",
      "That save didn't go through. Go back to the plan and tap Save again.",
      "Removed from My Plans. The plan itself isn't affected.",
      "That didn't work. Try again.",
      "Too many tries. Try again in a while.",
      "Your turn",
      "Waiting for the others",
      "Results are in",
      "Invite",
      "Remove",
      "Remove this plan? You can't get it back.",
      "Cancel",
      "No matches this time.",
      "This plan ended before everyone finished.",
      "No saved plans yet. Tap Save to My Plans in any plan you",
      "Start a plan",
      "Upcoming",
      "Past",
    ]) {
      expect(s, t).toContain(t);
    }
  });

  it("signed-out lines", () => {
    const s = read("page.tsx");
    expect(s).toContain('"Sign in to save this plan."');
    expect(s).toContain('"Sign in to see plans you\'ve saved."');
    expect(s).toContain('next="plans"');
  });

  it("load failure", () => {
    expect(read("load-failed.tsx")).toContain("We couldn't load your plans. Try again.");
  });

  it("no counts or names on rows", () => {
    const s = read("plans-view.tsx");
    for (const w of ["joined", "groupSize", "progress", "participant", "email", "matchIds"]) {
      expect(s).not.toContain(w);
    }
  });

  it("never prefetched", () => {
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".tsx"))) {
      const s = read(f);
      for (const m of s.matchAll(/<(PrimaryLink|Link)\b[^>]*>/g)) {
        expect(m[0], `${f}: ${m[0]}`).toContain("prefetch={false}");
      }
    }
  });

  it("client list, server page", () => {
    expect(read("plans-view.tsx").startsWith('"use client"')).toBe(true);
    expect(read("page.tsx")).not.toMatch(/^\s*["']use client/m);
    const a = read("actions.ts");
    expect(a.startsWith('"use server"')).toBe(true);
    expect([...a.matchAll(/^export\s+(?:async\s+)?(?:function|const|type|let)\s+(\w+)/gm)].map((m) => m[1])).toEqual([
      "plansAction",
      "showMatches",
      "retryMatch",
    ]);
    expect(a.match(/refresh\(\)/g)?.length).toBe(1);
    expect(a).toMatch(/kind === "removed"\) refresh\(\)/);
  });

  it("the device date splits the list", () => {
    const s = read("plans-view.tsx");
    expect(s).toContain("useSyncExternalStore");
    expect(s).toContain("localDate(new Date())");
    expect(s).toContain("splitPlans(");
  });

  it("past matches", () => {
    const s = read("past-matches.tsx");
    expect(s.startsWith('"use client"')).toBe(true);
    for (const t of [
      "Show matches",
      "Loading…",
      "Try again",
      "Too many tries. Try again in a while.",
      "That didn't work. Try again.",
      "photos={false}",
    ]) {
      expect(s, t).toContain(t);
    }
    expect(read("plans-view.tsx")).toContain("<PastMatches planId={row.id} />");
    const a = read("actions.ts");
    expect(a).toContain("getPlaceDetailsWithEnv(id, { hours: false })");
    for (const w of ["sealPhotoRef", 'photo: "row"', 'photo: "card"', "DETAILS_HOURS_FIELD_MASK", "console."]) {
      expect(a, w).not.toContain(w);
    }
  });

  it("Open here", () => {
    const s = read("plans-view.tsx");
    for (const t of [
      "Open",
      "Open this plan here? If it's open on another phone or browser, it moves here and stops working there.",
      "Open here",
      "Cancel",
      "window.location.assign(",
    ]) {
      expect(s, t).toContain(t);
    }
    const live = s.indexOf("if (row.live) {");
    const liveEnd = s.indexOf("return (", s.indexOf("</>", live));
    const open = s.indexOf("Open\n");
    expect(open).toBeGreaterThan(live);
    expect(open).toBeLessThan(liveEnd);
    expect(s.indexOf("Open here", liveEnd)).toBe(-1);
    const m = readFileSync(join(process.cwd(), "src/lib/auth/my-plans.ts"), "utf8");
    for (const t of ["moveCookieName(sessionId)", "httpOnly: true", "maxAge: MOVE_COOKIE_MAX_AGE_S"]) {
      expect(m, t).toContain(t);
    }
    for (const w of ["participantCookieName", "setParticipantCookie", "newParticipantToken", "p_"]) {
      expect(m, w).not.toContain(w);
    }
  });
});
