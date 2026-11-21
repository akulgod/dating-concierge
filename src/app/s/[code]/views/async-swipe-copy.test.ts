import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) =>
  readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const share = read("share.tsx");
const waitingPicks = read("waiting-picks.tsx");
const swipe = read("swipe.tsx");
const waiting = read("waiting.tsx");
const results = read("results.tsx");
const nudgeButton = read("nudge-button.tsx");
const page = readFileSync(new URL("../page.tsx", import.meta.url), "utf8");

describe("async-swipe copy", () => {
  it("AT1: the start screen says Start, legacy keeps Start swiping", () => {
    expect(share).toContain("Send this to the person you're deciding with.");
    expect(share).toContain("Or start now. They can join whenever.");
    expect(share).toContain('"Start swiping"');
    expect(share).toContain(': "Start"');
    expect(share).not.toContain("Pick what you're into");
  });

  it("R4: getting ready screen", () => {
    expect(waitingPicks).toContain("Getting your cards ready…");
    expect(waitingPicks).toContain("<RefreshPoller");
    expect(waitingPicks).not.toMatch(
      /ShareControls|guestJoined|other person|participants/,
    );
    expect(waitingPicks).toMatch(/export function WaitingPicksView\(\)/);
  });

  it("AT6: round-2 line", () => {
    const line = "No match yet. Here are a few more ideas.";
    expect(swipe.split(line).length - 1).toBe(1);
    expect(swipe).toContain("round === 2");
  });

  it("R9: no other round text", () => {
    const code = swipe
      .split("\n")
      .filter((l) => !l.startsWith("import"))
      .join("\n");
    expect(code).not.toMatch(/round 2|second round|their|swap/i);
  });

  it("AT3: done screen copy without a guest", () => {
    expect(waiting).toContain(
      "You're done. Now send this to the person you're deciding with.",
    );
    expect(waiting).toContain(
      "Come back to this link on this browser to see what you both liked.",
    );
    expect(waiting).toContain(
      "<ShareControls code={code} showStart={false} />",
    );
  });

  it("R15/D16: done screen copy with a guest", () => {
    expect(waiting).toContain('"You\'re done."');
    expect(waiting.split("They haven't finished yet.").length - 1).toBe(1);
    expect(waiting).toContain('label="Nudge them"');
    expect(waiting).toContain("NUDGE_DONE_MESSAGE");
  });

  it("AT26: the done screen depends only on code and guestJoined", () => {
    expect(waiting).toContain(
      "export function WaitingView({ code, full, group, progress }: { code: string; full: boolean; group: boolean; progress: Progress | null })",
    );
    const body = waiting
      .split("\n")
      .filter((l) => !l.startsWith("import"))
      .join("\n");
    expect(body).not.toMatch(/round|finishedAt|participants|swipe|count|deck/i);
    expect(page).toContain(
      '<WaitingView code={code} full={full} group={kind === "group"} progress={state.progress} />',
    );
  });

  it("AT31: results nudge only when finishedLast", () => {
    expect(page).toContain("nudge={state.finishedLast}");
    expect(results).toMatch(/\{nudge && \(/);
    expect(results).toContain('"Tell them the results are in"'); // T19: pair label, inside the kind ternary
    expect(results).toContain("NUDGE_RESULTS_MESSAGE");
  });

  it("AT32/R18: the nudge never talks to anyone", () => {
    expect(nudgeButton).not.toMatch(
      /console\.|fetch\(|@vercel\/analytics|track\(|from "\.\.\/actions"|"use server"/,
    );
    expect(nudgeButton).toContain("navigator.share(");
    expect(nudgeButton).toContain("navigator.clipboard.writeText(");
    expect(nudgeButton).toContain("AbortError");
  });

  it("AT36/R20: no attribution wording anywhere in the session screens", () => {
    const root = new URL("../", import.meta.url);
    const files = (readdirSync(root, { recursive: true }) as string[]).filter(
      (f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f),
    );
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      expect(readFileSync(new URL(f, root), "utf8"), f).not.toMatch(
        /their picks|their deck|they chose|picked for you/i,
      );
    }
  });
});
