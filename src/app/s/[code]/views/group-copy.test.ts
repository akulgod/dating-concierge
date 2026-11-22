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

describe("group copy (T19)", () => {
  const deck = read("swipe-deck.tsx");
  const swipe = read("swipe.tsx");
  const results = read("results.tsx");
  const join = read("join.tsx");
  const deadEnd = read("dead-end.tsx");

  it("AT23: the swipe deck takes counts from the reply", () => {
    expect(deck).toContain("setProgress(");
    expect(deck).toContain("result.progress");
    expect(deck).toContain("<GroupProgress");
  });

  it("AT23a: no polling on the swipe screen", () => {
    for (const src of [swipe, deck]) {
      expect(src).not.toContain("RefreshPoller");
      expect(src).not.toContain("setInterval(");
    }
    // Today's count in swipe-deck.tsx (recorded in T19): 3.
    expect(deck.split("router.refresh()").length - 1).toBe(3);
  });

  it("AT34: group heading", () => {
    expect(results).toContain("Your group said yes to:");
    expect(results).toContain("You both said yes to:");
    expect(results).not.toMatch(/unanimous|everyone liked|all of you/i);
  });

  it("AT35: solo copy", () => {
    expect(results).toContain("Your picks");
    expect(results).toContain("Nothing grabbed you this time.");
  });

  it("AT33: nobody liked anything", () => {
    expect(results).toContain("You didn't overlap on anything this time. Fresh deck?");
  });

  it("AT36: group nudge label", () => {
    expect(results).toContain("Tell everyone the results are in");
    expect(results).toContain("Tell them the results are in");
    expect(page).toContain("nudge={state.finishedLast}");
  });

  it("R20: no counts on results", () => {
    expect(results).not.toMatch(/\d+ of \d+|liked by|count/i);
  });

  it("AT18: group join line", () => {
    expect(join).toContain("you&apos;ll only see what most of you like.");
    expect(join).toContain("what you <em>both</em> like.");
  });

  it("R12: join and full receive no session data", () => {
    const joinBlock = page.split('case "join":')[1].split("case ")[0];
    expect(joinBlock).toContain("code={code}");
    expect(joinBlock).toContain("occasion=");
    expect(joinBlock).toContain("group={state.session.groupSize >= 3}");
    expect(joinBlock.match(/\b\w+=\{/g)?.length).toBe(3);
    const fullBlock = page.split('case "full":')[1].split("case ")[0];
    expect(fullBlock.trim()).toBe("return <FullView pair={state.session.groupSize === 2} />;");
  });

  it("AT68: near-miss footnote", () => {
    expect(results).toContain("Some of you liked each of these.");
    expect(results).toContain("One of you liked each of these.");
  });

  it("AT17/AT68: full screen copy", () => {
    expect(deadEnd).toContain("This session is full.");
    expect(deadEnd).toContain("This session already has two people.");
    expect(deadEnd).toContain("FullView({ pair }: { pair: boolean })");
  });
});
