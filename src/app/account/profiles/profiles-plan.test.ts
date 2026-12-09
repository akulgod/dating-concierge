import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), "src/app/account/profiles", p), "utf8");
const list = read("profiles-list.tsx");
const planner = read("friends-planner.tsx");
const page = read("page.tsx");

describe("plan for friends", () => {
  it("shows the button only with profiles and opens the setup before starting", () => {
    expect(list).toContain("showPlanButton(profiles) &&");
    expect(list).toContain("Plan for friends");
    expect(list).toContain("opened();");
    expect(list).toContain('dispatch({ type: "start" })');
    expect(list.indexOf("opened();")).toBeLessThan(list.indexOf('dispatch({ type: "start" })'));
  });

  it("selection hides everything else", () => {
    const start = list.indexOf('if (plan.mode !== "list")');
    const end = list.indexOf("return (", start + 40);
    const slice = list.slice(start, end);
    expect(slice).toContain("<FriendsPlanner");
    for (const t of ["Add a friend", "Edit", "Delete", "<ProfileEditor", "<Section"]) {
      expect(slice).not.toContain(t);
    }
  });

  it("has the selection copy and limits", () => {
    for (const t of [
      "Who are you planning for?",
      "Up to 5 at a time.",
      "disabled={state.selected.length === 0}",
      "disabled={state.full && !state.selected.includes(p.id)}",
      "Next",
      "Cancel",
      "<PickTile",
    ]) {
      expect(planner).toContain(t);
    }
  });

  it("cancel shows the nav again", () => {
    expect(list).toContain('dispatch({ type: "cancel" });\n          closed();');
  });

  it("back from the occasion returns to the selection", () => {
    expect(planner).toContain('onBack: () => dispatch({ type: "back" })');
  });

  it("only chip-id sets reach the setup", () => {
    expect(planner.split("<SetupFlow").length - 1).toBe(1);
    expect(planner).toContain(
      '<SetupFlow mixIn={{ sets: state.sets, onBack: () => dispatch({ type: "back" }) }} />',
    );
    for (const t of ["fromCode", "prefill", "createSession"]) expect(planner).not.toContain(t);
  });

  it("the page resets when left", () => {
    expect(page).toContain('<SetupShell top={<AppTopNav current="/account/profiles" />} nav={<AppNav current="/account/profiles" />}>');
    expect(page).toContain("</SetupShell>");
    expect(page).not.toContain("AppShell");
  });

  it("touches no URL, history or storage", () => {
    for (const src of [list, planner]) {
      for (const t of [
        "useRouter",
        "router.",
        "history.",
        "location.",
        "localStorage",
        "sessionStorage",
        "document.title",
        "fetch(",
        "console.",
        "logEvent",
      ]) {
        expect(src).not.toContain(t);
      }
    }
  });

  it("is a client module", () => {
    expect(planner.startsWith('"use client"')).toBe(true);
  });
});
