import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(join(__dirname, f), "utf8");
const groupProgress = read("group-progress.tsx");
const waiting = read("waiting.tsx");
const waitingPool = read("waiting-pool.tsx");
const share = read("share.tsx");
const page = readFileSync(join(__dirname, "..", "page.tsx"), "utf8");

describe("group copy (T18)", () => {
  it("GroupProgress copy", () => {
    expect(groupProgress).toContain(" here</p>");
    expect(groupProgress).toContain("{progress.kind}");
    expect(groupProgress).toContain("progress.here < progress.size");
    expect(groupProgress).not.toMatch(/\b(name|role|participants|token)\b/);
  });

  it("AT27/AT41: group done copy", () => {
    expect(waiting).toContain("Not everyone has finished yet.");
    expect(waiting).toContain("<GroupProgress");
    expect(waiting.split("They haven't finished yet.").length - 1).toBe(1);
  });

  it("AT52: group places-waiting copy", () => {
    expect(waitingPool).toContain("Not everyone has picked yet.");
    expect(waitingPool).toContain("<GroupProgress");
    expect(waitingPool).toContain("They haven't finished yet.");
  });

  it("pairs unchanged", () => {
    expect(share).toContain("Send this to the person you're deciding with.");
  });

  it("AT68: group copy, exact strings", () => {
    expect(share).toContain("Send this to the people you're deciding with.");
    expect(waiting).toContain("You're done. Now send this to the people you're deciding with.");
    expect(waiting).toContain("Come back to this link on this browser to see the results.");
    expect(waitingPool).toContain("Nice, you've picked. Now send this to the people you're deciding with.");
    expect(waitingPool).toContain("Your cards appear once everyone has picked. Come back to this link on this browser.");
    expect(waiting).toContain("You're done. Now send this to the person you're deciding with.");
    expect(waiting).toContain("to see what you both liked.");
    expect(waitingPool).toContain("Nice, you've picked. Now send this to the person you're deciding with.");
    expect(waitingPool).toContain("Your cards appear once they've picked too.");
  });

  it("AT68 (solo): solo waits on the getting-ready screen", () => {
    const block = page.split('case "waiting_pool":')[1].split("case ")[0];
    expect(block).toContain("<WaitingPicksView />");
    expect(block).toContain('kind === "solo"');
  });

  it("R13: counts only from the core", () => {
    expect(page).toContain("progress={state.progress}");
    const blocks = [
      page.split('case "waiting_pool":')[1].split("case ")[0],
      page.split('case "waiting":')[1].split("case ")[0],
    ].join("\n");
    expect(blocks).not.toContain(".length");
  });
});
