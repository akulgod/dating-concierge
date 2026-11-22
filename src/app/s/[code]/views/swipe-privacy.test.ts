import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const deck = read("./swipe-deck.tsx");
const view = read("./swipe.tsx");
const popup = read("./match-popup.tsx");
const page = read("../page.tsx");
const swipeScreen = [deck, view, popup];

describe("swipe screen privacy (live-match)", () => {
  it("AT12: the swipe screen gets only the caller's own cards", () => {
    expect(page).toContain(
      "<SwipeView code={code} cards={cards} total={state.cards.length} startIndex={startIndex} round={state.round} progress={state.progress ?? undefined} />",
    );
  });

  it("AT12/R5: nothing about the other person on the swipe screen", () => {
    const banned = /participants|otherId|finishedAt|guestJoined|matches so far|they're done|they are done/i;
    for (const src of swipeScreen) expect(src).not.toMatch(banned);
  });

  it("AT23/R16: no polling or Supabase on the swipe screen", () => {
    const banned = /setInterval|RefreshPoller|@supabase|supabase\./;
    for (const src of swipeScreen) expect(src).not.toMatch(banned);
  });

  it("R8: pop-ups go through the queue", () => {
    for (const s of ["addMatch(", "dismissMatch(", "deckSettled(", "saveWithRetry(", "<MatchPopup", "key={popupCard.id}"]) {
      expect(deck).toContain(s);
    }
  });

  it("R9: the pop-up blocks swiping", () => {
    expect(deck.match(/popupOpen\(\)/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });

  it("R9: focus returns to the Like button", () => {
    expect(deck).toContain("ref={likeRef}");
    expect(deck).toContain("likeRef.current?.focus()");
  });

  it("AT14 (async-swipe): likes are loaded only behind needsLikes", () => {
    const loader = read("../../../../lib/session-view.ts");
    expect(loader).toContain("needsLikes(");
    expect(loader.match(/getLikedIds\(/g)?.length).toBe(1);
    expect(loader).toMatch(/needsLikes\([^)]*\)\s*\?\s*await getLikedIds\(/);
  });

  it("R25: the repair builds only the caller's deck", () => {
    const loader = read("../../../../lib/session-view.ts");
    expect(loader).toContain("ensureParticipantDeck(caller.id)");
    expect(loader.match(/ensureParticipantDeck\(/g)?.length).toBe(1);
  });

  it("A1: results use catalogue order", () => {
    expect(page).toContain("getActivitiesInCatalogueOrder(");
    expect(page).toContain("state.results");
    // Per-person likes are loaded only in session-view.ts (behind needsLikes), never here.
    expect(page).not.toContain("getLikedIds");
    const results = page.slice(page.indexOf('case "results"'));
    expect(results).not.toContain("getDeckActivities(");
  });
});
