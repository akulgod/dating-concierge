import { describe, expect, it } from "vitest";
import { PLACES_CHIP_IDS } from "./places";
import type { ProfileRow } from "./profiles";
import { PLAN_LIST, planReducer, showPlanButton, toMixInSets, type PlanState } from "./friends-plan";

const row = (id: string, kind: "friend" | "group", name: string, interests: ProfileRow["interests"]): ProfileRow => ({
  id,
  kind,
  name,
  interests,
});
const profiles: ProfileRow[] = [
  row("id-sam", "friend", "Sam", ["eat"]),
  row("id-alex", "friend", "Alex", ["games", "parks"]),
  row("id-crew", "group", "Climbing crew", ["parks"]),
  row("id-f4", "friend", "Dana", ["coffee"]),
  row("id-f5", "friend", "Eli", ["museums"]),
  row("id-f6", "friend", "Finn", ["drinks"]),
];

const select = (ids: string[]): PlanState => {
  let s = planReducer(PLAN_LIST, { type: "start" });
  for (const id of ids) s = planReducer(s, { type: "toggle", id });
  return s;
};

describe("friends plan reducer", () => {
  it("start opens an empty selection", () => {
    expect(planReducer(PLAN_LIST, { type: "start" })).toEqual({ mode: "select", selected: [], full: false });
  });

  it("shows the button only with profiles", () => {
    expect(showPlanButton([])).toBe(false);
    expect(showPlanButton([profiles[0]])).toBe(true);
  });

  it("toggles on and off", () => {
    const s = select(["id-sam", "id-alex"]);
    expect(s).toMatchObject({ selected: ["id-sam", "id-alex"] });
    expect(planReducer(s, { type: "toggle", id: "id-sam" })).toMatchObject({ selected: ["id-alex"] });
  });

  it("allows five at most", () => {
    const five = ["id-sam", "id-alex", "id-crew", "id-f4", "id-f5"];
    const s = select(five);
    expect(s).toMatchObject({ selected: five, full: true });
    const again = planReducer(s, { type: "toggle", id: "id-f6" });
    expect(again).toMatchObject({ selected: five, full: true });
    const fewer = planReducer(s, { type: "toggle", id: "id-f5" });
    expect(fewer).toMatchObject({ full: false });
    expect((fewer as { selected: string[] }).selected).toHaveLength(4);
  });

  it("next does nothing with nothing selected", () => {
    const s = select([]);
    expect(planReducer(s, { type: "next", profiles })).toBe(s);
  });

  it("cancel returns to the list", () => {
    expect(planReducer(select(["id-sam"]), { type: "cancel" })).toEqual({ mode: "list" });
  });

  it("back keeps the selection", () => {
    const setup = planReducer(select(["id-sam", "id-crew"]), { type: "next", profiles });
    expect(setup.mode).toBe("setup");
    expect(planReducer(setup, { type: "back" })).toEqual({
      mode: "select",
      selected: ["id-sam", "id-crew"],
      full: false,
    });
  });

  it("sets hold chip ids only", () => {
    const s = planReducer(select(["id-sam", "id-crew"]), { type: "next", profiles });
    if (s.mode !== "setup") throw new Error("expected setup");
    expect(s.sets).toEqual([["eat"], ["parks"]]);
    const json = JSON.stringify(s.sets);
    expect(json).not.toContain("Sam");
    expect(json).not.toContain("Climbing");
    expect(json).not.toContain("id-");
    for (const set of s.sets) for (const id of set) expect(PLACES_CHIP_IDS).toContain(id);
  });

  it("orders by the list, not by tap order", () => {
    expect(toMixInSets(["id-crew", "id-alex", "id-sam"], profiles)).toEqual([["games", "parks"], ["eat"], ["parks"]]);
  });

  it("fixes the sets at next", () => {
    const s = planReducer(select(["id-sam"]), { type: "next", profiles });
    const edited = profiles.map((p) => (p.id === "id-sam" ? { ...p, interests: ["parks" as const] } : p));
    expect(edited[0].interests).toEqual(["parks"]);
    expect(s).toMatchObject({ sets: [["eat"]] });
  });

  it("skips a profile deleted before next", () => {
    expect(toMixInSets(["id-sam", "gone"], profiles)).toEqual([["eat"]]);
  });

  it("returns fresh arrays", () => {
    const out = toMixInSets(["id-sam"], profiles);
    out[0].push("parks");
    expect(profiles[0].interests).toEqual(["eat"]);
  });

  it("resets from setup", () => {
    const setup = planReducer(select(["id-sam"]), { type: "next", profiles });
    expect(planReducer(setup, { type: "reset" })).toEqual({ mode: "list" });
  });

  it("ignores actions that do not apply to a mode", () => {
    expect(planReducer(PLAN_LIST, { type: "toggle", id: "id-sam" })).toBe(PLAN_LIST);
    expect(planReducer(PLAN_LIST, { type: "next", profiles })).toBe(PLAN_LIST);
    const setup = planReducer(select(["id-sam"]), { type: "next", profiles });
    expect(planReducer(setup, { type: "toggle", id: "id-alex" })).toBe(setup);
  });

  it("AT20 sets are copied at Next", () => {
    const linked = [row("id-sam", "friend", "Sam", ["eat"])].map((p) => ({ ...p, link: { valid: true } }));
    const setup = planReducer(select(["id-sam"]), { type: "next", profiles: linked });
    const later = linked.map((p) => ({ ...p, interests: ["parks" as const] }));
    expect(later[0].interests).toEqual(["parks"]);
    const back = planReducer(setup, { type: "back" });
    expect(back.mode).toBe("select");
    expect(setup).toMatchObject({ sets: [["eat"]] });
  });

  it("AT21 a new plan uses the latest picks", () => {
    const latest = [{ ...row("id-sam", "friend", "Sam", ["parks"]), link: { valid: true } }];
    const s = planReducer(select(["id-sam"]), { type: "next", profiles: latest });
    expect(s).toMatchObject({ sets: [["parks"]] });
  });

  it("AT4 asks can't be selected", () => {
    expect(toMixInSets(["ask-id"], profiles)).toEqual([]);
  });
});
