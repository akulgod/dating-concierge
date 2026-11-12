import { describe, expect, it } from "vitest";
import { resolveView, type ViewInput, type ViewParticipant } from "./view";

const DAY = 24 * 60 * 60 * 1000;
const MIN = 60 * 1000;
const created = new Date("2026-11-12T12:00:00Z");
const session = { expiresAt: new Date(created.getTime() + 7 * DAY) };
const DECK = 25;
const later = new Date(created.getTime() + DAY);

const creator = (finishedAt: Date | null = null): ViewParticipant => ({ role: "creator", finishedAt });
const guest = (finishedAt: Date | null = null): ViewParticipant => ({ role: "guest", finishedAt });
const done = new Date(created.getTime() + 60 * MIN);

function view(overrides: Partial<ViewInput>) {
  return resolveView({
    session,
    participants: [creator()],
    caller: null,
    callerSwipeCount: 0,
    now: later,
    skipShare: false,
    deckBuilt: true,
    callerSubmittedPicks: false,
    ...overrides,
  });
}

describe("resolveView: link states", () => {
  it("AT20: unknown code shows not_found", () => {
    expect(view({ session: null, participants: [] })).toBe("not_found");
  });

  it("not_found wins even if a caller were somehow passed", () => {
    expect(view({ session: null, participants: [], caller: creator() })).toBe("not_found");
  });

  describe("AT19: expiry boundaries", () => {
    const at = (ms: number) => new Date(created.getTime() + ms);

    it("expired at 7 days + 1 minute", () => {
      expect(view({ now: at(7 * DAY + MIN) })).toBe("expired");
    });
    it("still works at 6 days 23 hours", () => {
      expect(view({ now: at(6 * DAY + 23 * 60 * MIN) })).toBe("join");
    });
    it("expired exactly at expires_at (now >= expires_at)", () => {
      expect(view({ now: at(7 * DAY) })).toBe("expired");
    });
    it("not expired 1 ms before expires_at", () => {
      expect(view({ now: at(7 * DAY - 1) })).toBe("join");
    });

    it("expired hides everything from participants too, including results", () => {
      const now = at(7 * DAY + MIN);
      const both = [creator(done), guest(done)];
      expect(view({ now, participants: both, caller: both[0], callerSwipeCount: DECK })).toBe("expired");
      expect(view({ now, participants: both, caller: both[1], callerSwipeCount: DECK })).toBe("expired");
      expect(view({ now, participants: [creator()], caller: creator() })).toBe("expired");
    });

    it("expired hides full/join from visitors", () => {
      const now = at(7 * DAY + MIN);
      expect(view({ now, participants: [creator(), guest()] })).toBe("expired");
    });
  });
});

describe("resolveView: visitors (no matching cookie)", () => {
  it("AT4: no guest yet → join", () => {
    expect(view({ participants: [creator()] })).toBe("join");
  });

  it("AT4: join regardless of how far the creator has got", () => {
    expect(view({ participants: [creator(done)] })).toBe("join");
  });

  it("AT5: creator and guest present → full", () => {
    expect(view({ participants: [creator(), guest()] })).toBe("full");
  });

  it("AT5: full even when both have finished (no results for a third browser)", () => {
    expect(view({ participants: [creator(done), guest(done)] })).toBe("full");
  });

  it("AT7: a participant's link in a different browser (no cookie) → full", () => {
    // Same session state the guest would see as 'swipe'; without the cookie it's just a visitor.
    const state = { participants: [creator(), guest()], callerSwipeCount: 10 };
    expect(view({ ...state, caller: guest() })).toBe("swipe");
    expect(view({ ...state, caller: null })).toBe("full");
  });

  it("a visitor's swipe count is ignored", () => {
    expect(view({ participants: [creator(), guest()], callerSwipeCount: DECK })).toBe("full");
  });
});

describe("resolveView: creator", () => {
  it("no guest, no swipes → share", () => {
    expect(view({ participants: [creator()], caller: creator() })).toBe("share");
  });

  it("no guest, has started swiping → swipe (A2)", () => {
    expect(view({ participants: [creator()], caller: creator(), callerSwipeCount: 1 })).toBe("swipe");
  });

  it("guest joined, no swipes → swipe", () => {
    expect(view({ participants: [creator(), guest()], caller: creator() })).toBe("swipe");
  });

  it("finished, no guest → waiting (AT13 state)", () => {
    expect(
      view({ participants: [creator(done)], caller: creator(done), callerSwipeCount: DECK }),
    ).toBe("waiting");
  });

  it("AT14: finished, guest still swiping → waiting, not results", () => {
    expect(
      view({ participants: [creator(done), guest()], caller: creator(done), callerSwipeCount: DECK }),
    ).toBe("waiting");
  });

  it("both finished → results", () => {
    expect(
      view({ participants: [creator(done), guest(done)], caller: creator(done), callerSwipeCount: DECK }),
    ).toBe("results");
  });
});

describe("resolveView: guest", () => {
  it("AT4: just joined → swipe (first card), never share", () => {
    expect(view({ participants: [creator(), guest()], caller: guest() })).toBe("swipe");
  });

  it("AT6 state: 10 of 25 swiped → swipe", () => {
    expect(view({ participants: [creator(), guest()], caller: guest(), callerSwipeCount: 10 })).toBe("swipe");
  });

  it("AT14: finished, creator still swiping → waiting", () => {
    expect(
      view({ participants: [creator(), guest(done)], caller: guest(done), callerSwipeCount: DECK }),
    ).toBe("waiting");
  });

  it("both finished → results", () => {
    expect(
      view({ participants: [creator(done), guest(done)], caller: guest(done), callerSwipeCount: DECK }),
    ).toBe("results");
  });
});

describe("resolveView: finishing rules", () => {
  it("AT14: results need BOTH finished; one finished is never enough", () => {
    // Fails if the 'other participant must have finished' rule is removed.
    for (const caller of [creator(done), guest(done)]) {
      const other = caller.role === "creator" ? guest() : creator();
      expect(view({ participants: [caller, other], caller, callerSwipeCount: DECK })).toBe("waiting");
    }
  });

  it("the other person's swipe progress can't unlock results; only their finished_at", () => {
    // The caller has finished; the other hasn't, however far they've got (their swipes aren't an input).
    expect(
      view({ participants: [creator(), guest(done)], caller: guest(done), callerSwipeCount: DECK }),
    ).toBe("waiting");
  });

  it("finished is finished_at alone: all cards swiped without it is still swiping (symmetric with the other person)", () => {
    // Otherwise the caller could see results while the other person, who judges
    // the caller by finished_at, keeps waiting.
    expect(
      view({ participants: [creator(done), guest()], caller: guest(), callerSwipeCount: DECK }),
    ).toBe("swipe");
  });

  it("caller with finished_at set is finished whatever the count", () => {
    expect(
      view({ participants: [creator(), guest(done)], caller: guest(done), callerSwipeCount: 3 }),
    ).toBe("waiting");
  });

  it("caller one card short is still swiping", () => {
    expect(
      view({ participants: [creator(done), guest()], caller: guest(), callerSwipeCount: DECK - 1 }),
    ).toBe("swipe");
  });
});

describe("resolveView: skipShare (Start swiping)", () => {
  it("creator, no guest, 0 swipes, skipShare → swipe", () => {
    expect(view({ participants: [creator()], caller: creator(), skipShare: true })).toBe("swipe");
  });

  it("changes nothing for visitors", () => {
    expect(view({ participants: [creator()], skipShare: true })).toBe("join");
    expect(view({ participants: [creator(), guest()], skipShare: true })).toBe("full");
  });

  it("changes nothing for a guest or a finished creator", () => {
    expect(view({ participants: [creator(), guest()], caller: guest(), skipShare: true })).toBe("swipe");
    expect(
      view({ participants: [creator(done)], caller: creator(done), callerSwipeCount: DECK, skipShare: true }),
    ).toBe("waiting");
  });

  it("changes nothing for expired or not_found", () => {
    const now = new Date(created.getTime() + 8 * DAY);
    expect(view({ now, caller: creator(), skipShare: true })).toBe("expired");
    expect(view({ session: null, participants: [], skipShare: true })).toBe("not_found");
  });
});

describe("resolveView: picks (preferences)", () => {
  const nodeck = { deckBuilt: false };
  const at = (ms: number) => new Date(created.getTime() + ms);

  it("AT1: creator on share, no guest, taps 'Pick what you're into' (skipShare) -> picks", () => {
    expect(view({ ...nodeck, participants: [creator()], caller: creator(), skipShare: true })).toBe("picks");
  });
  it("creator, no guest, no skipShare, not submitted -> share", () => {
    expect(view({ ...nodeck, participants: [creator()], caller: creator() })).toBe("share");
  });
  it("AT2: guest who just joined -> picks, not a card", () => {
    expect(view({ ...nodeck, participants: [creator(), guest()], caller: guest() })).toBe("picks");
  });
  it("creator after guest joined, not submitted -> picks (no share)", () => {
    expect(view({ ...nodeck, participants: [creator(), guest()], caller: creator() })).toBe("picks");
  });
  it("AT4a: creator submitted, no guest -> waiting_picks", () => {
    const base = { ...nodeck, participants: [creator()], caller: creator(), callerSubmittedPicks: true };
    expect(view(base)).toBe("waiting_picks");
    expect(view({ ...base, skipShare: true })).toBe("waiting_picks");
  });
  it("AT4b: creator submitted, guest joined but not submitted -> waiting_picks", () => {
    expect(
      view({ ...nodeck, participants: [creator(), guest()], caller: creator(), callerSubmittedPicks: true }),
    ).toBe("waiting_picks");
  });
  it("AT30: guest submitted, creator not -> waiting_picks", () => {
    expect(
      view({ ...nodeck, participants: [creator(), guest()], caller: guest(), callerSubmittedPicks: true }),
    ).toBe("waiting_picks");
  });
  it("both submitted, deck not built yet -> waiting_picks (poll repairs)", () => {
    expect(
      view({ ...nodeck, participants: [creator(), guest()], caller: creator(), callerSubmittedPicks: true }),
    ).toBe("waiting_picks");
  });
  it("AT28: without a deck a caller never gets swipe, whatever their swipe count or finished_at", () => {
    for (const callerSwipeCount of [0, 3, 25]) {
      for (const finishedAt of [null, done]) {
        for (const callerSubmittedPicks of [false, true]) {
          const result = view({
            ...nodeck,
            participants: [creator(finishedAt), guest()],
            caller: creator(finishedAt),
            callerSwipeCount,
            callerSubmittedPicks,
          });
          expect(["picks", "waiting_picks"]).toContain(result);
        }
      }
    }
  });
  it("AT25: visitor on a full deck-less session -> full; no guest -> join (picks flag ignored)", () => {
    expect(view({ ...nodeck, participants: [creator(), guest()], callerSubmittedPicks: true })).toBe("full");
    expect(view({ ...nodeck, participants: [creator()], callerSubmittedPicks: true })).toBe("join");
  });
  it("AT27: a participant of another session is a visitor here", () => {
    expect(view({ ...nodeck, participants: [creator(), guest()], caller: null })).toBe("full");
    expect(view({ ...nodeck, participants: [creator()], caller: null })).toBe("join");
  });
  it("AT26/AT33: expired wins over picks and waiting_picks", () => {
    const now = at(7 * DAY + MIN);
    for (const callerSubmittedPicks of [true, false]) {
      expect(view({ ...nodeck, now, participants: [creator()], caller: creator(), callerSubmittedPicks })).toBe(
        "expired",
      );
    }
  });
  it("AT33: at 6 days 23 hours a submitted creator still waits", () => {
    expect(
      view({
        ...nodeck,
        now: at(6 * DAY + 23 * 60 * MIN),
        participants: [creator()],
        caller: creator(),
        callerSubmittedPicks: true,
      }),
    ).toBe("waiting_picks");
  });
  it("deck built: picks inputs are ignored (core-loop rules)", () => {
    expect(
      view({ deckBuilt: true, callerSubmittedPicks: true, participants: [creator(), guest()], caller: guest() }),
    ).toBe("swipe");
  });
  it("AT34: legacy session (deck built, no picks rows): creator on card 11 -> swipe; new guest -> swipe", () => {
    const base = { deckBuilt: true, callerSubmittedPicks: false, participants: [creator(), guest()] };
    expect(view({ ...base, caller: creator(), callerSwipeCount: 10 })).toBe("swipe");
    expect(view({ ...base, caller: guest(), callerSwipeCount: 0 })).toBe("swipe");
  });
  it("AT29: ViewInput carries only booleans about picks", () => {
    const input: ViewInput = {
      session,
      participants: [],
      caller: null,
      callerSwipeCount: 0,
      now: later,
      skipShare: false,
      deckBuilt: true,
      callerSubmittedPicks: false,
      // @ts-expect-error the other person's picks can't be an input
      otherPicks: ["a"],
    };
    expect(typeof input.callerSubmittedPicks).toBe("boolean");
  });
});
