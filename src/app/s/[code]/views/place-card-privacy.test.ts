import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const deck = read("swipe-deck.tsx");
const hook = read("use-place-views.ts");
const card = read("place-card.tsx");
const popup = read("match-popup.tsx");
const page = readFileSync(new URL("../page.tsx", import.meta.url), "utf8");

// The source of a top-level function, up to the next top-level function.
function fn(src: string, name: string): string {
  const start = src.indexOf(`function ${name}`);
  expect(start).toBeGreaterThan(-1);
  const rest = src.slice(start + 1);
  const next = rest.search(/\n(export )?function /);
  return next === -1 ? rest : rest.slice(0, next);
}
const count = (s: string, sub: string) => s.split(sub).length - 1;

describe("place card on the swipe screen", () => {
  it("AT35: only current and next", () => {
    expect(count(deck, "<CardFace")).toBe(2);
    expect(deck).toContain("<CardFace card={next}");
    expect(deck).toContain("<CardFace card={card}");
    const body = fn(deck, "CardFace");
    for (const tag of ["<PlaceCard", "<ActivityCard"]) {
      expect(count(deck, tag)).toBe(1);
      expect(body).toContain(tag);
    }
  });

  it("AT54: the client fetches only what wantedPlaceIds asks for", () => {
    expect(hook).toContain("wantedPlaceIds(");
    expect(hook).toContain("/card/${");
    expect(hook).toContain('cache: "no-store"');
    expect(hook).toContain("PlaceViewSchema");
    expect(hook).not.toMatch(/localStorage|sessionStorage|indexedDB/);
    expect(hook).not.toContain("console.");
  });

  it("AT55: Try again is single-flight", () => {
    const load = hook.slice(hook.indexOf("const load"));
    expect(load.indexOf("inFlight.current.has(")).toBeGreaterThan(-1);
    expect(load.indexOf("inFlight.current.has(")).toBeLessThan(load.indexOf("fetch("));
  });

  it("AT55: couldn't-load copy", () => {
    expect(card).toMatch(/Couldn('|&apos;)t load this place right now\./);
    expect(card).toContain("Try again");
    expect(card).toContain("Open in Google Maps");
  });

  it("AT56/R46: no attribution unless loaded", () => {
    for (const name of ["PlaceCardUnavailable", "PlaceCardLoading"]) {
      const body = fn(card, name);
      for (const w of ["GoogleMapsLogo", "GoogleMapsText", "PhotoCredit"]) expect(body).not.toContain(w);
    }
    const ok = fn(card, "PlaceCardOk");
    for (const w of ["GoogleMapsLogo", "PhotoCredit", "showAvatar"]) expect(ok).toContain(w);
  });

  it("AT56: one plain logo, last in the body", () => {
    expect(count(card, "<GoogleMapsLogo />")).toBe(1);
    expect(card).not.toContain("variant");
    expect(card).not.toContain("Outline");
    const ok = fn(card, "PlaceCardOk");
    expect(ok.indexOf("<GoogleMapsLogo />")).toBeGreaterThan(ok.indexOf("<PhotoCredit"));
    const line = ok.split("\n").find((l) => l.includes("<GoogleMapsLogo />"))!;
    expect(line).not.toContain("view.photo");
  });

  it("AT32: price label", () => {
    expect(card).toContain("aria-label={price.label}");
  });

  it("AT39/R31: pop-up", () => {
    expect(popup).not.toContain("PlacePhoto");
    expect(popup).not.toContain("<img");
    expect(deck).toMatch(/status === "ok" \? \{ \.\.\.found, title: popupView\.name \}/);
  });

  it("AT54/AT32: the page fetches current and next", () => {
    expect(page).toContain("loadPlaceViews(");
    expect(page).toContain("refs.slice(0, 2)");
    expect(page).toContain('photo: "card"');
    expect(page).toContain(
      "<SwipeView code={code} cards={cards} total={state.cards.length} startIndex={startIndex} round={state.round} progress={state.progress ?? undefined} />",
    );
  });

  it("AT33/R26: no next/image or Google host in views", () => {
    for (const f of readdirSync(new URL("./", import.meta.url)).filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"))) {
      const src = read(f);
      expect(src, f).not.toMatch(/from "next\/image"/);
      expect(src, f).not.toMatch(/googleusercontent|googleapis|gstatic/);
    }
  });
});
