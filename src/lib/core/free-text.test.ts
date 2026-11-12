import { describe, expect, it } from "vitest";
import { CATALOGUE, byTitle } from "./catalogue.fixture";
import { matchFreeText } from "./free-text";

const ids = (...titles: string[]) => titles.map((t) => byTitle(t).id);
const m = (text: string, list = CATALOGUE) => matchFreeText(text, list);

describe("matchFreeText", () => {
  it("AT18: 'Bowling!! maybe CLIMBING' matches Bowling and Indoor climbing", () => {
    expect(m("Bowling!! maybe CLIMBING")).toEqual(ids("Bowling", "Indoor climbing"));
  });
  it("AT19: 'movies' matches Movie at the cinema (one trailing s ignored)", () => {
    expect(m("movies")).toEqual(ids("Movie at the cinema"));
  });
  it("AT19: 'the new spa' matches nothing (words under 4 letters)", () => {
    expect(m("the new spa")).toEqual([]);
  });
  it("AT20: 'something fun with Sam, call 07700 900123' matches nothing", () => {
    expect(m("something fun with Sam, call 07700 900123")).toEqual([]);
  });
  it("AT50: seven activities named -> first 5 in catalogue order", () => {
    expect(m("karaoke hike climbing museum arcade picnic bowling")).toEqual(
      ids("Bowling", "Picnic in the park", "Arcade", "Museum or gallery", "Indoor climbing"),
    );
  });
  it("whole words only", () => {
    expect(m("bowl")).toEqual([]);
    expect(m("bowlingalley")).toEqual([]);
  });
  it("case-insensitive", () => {
    expect(m("KARAOKE")).toEqual(ids("Karaoke"));
  });
  it("'games' matches Board game cafe", () => {
    expect(m("games")).toEqual(ids("Board game cafe"));
  });
  it("stop-word in a title never matches", () => {
    expect(m("something")).toEqual([]);
  });
  it("empty and punctuation-only text match nothing", () => {
    expect(m("")).toEqual([]);
    expect(m("!!! ...")).toEqual([]);
  });
  it("result is in position order whatever the input order", () => {
    expect(m("Bowling!! maybe CLIMBING", [...CATALOGUE].reverse())).toEqual(
      ids("Bowling", "Indoor climbing"),
    );
  });
  it("never more than 5", () => {
    const text = CATALOGUE.map((a) => a.title.split(/\s+/).find((w) => w.length >= 4) ?? "")
      .join(" ");
    expect(m(text)).toHaveLength(5);
  });
});
