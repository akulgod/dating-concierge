import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const share = read("share.tsx");
const waitingPicks = read("waiting-picks.tsx");
const swipe = read("swipe.tsx");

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
    expect(waitingPicks).not.toMatch(/ShareControls|guestJoined|other person|participants/);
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
});
