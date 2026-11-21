import { describe, expect, it } from "vitest";
import { CATEGORY_IDS } from "./categories";
import {
  AVATAR_HOST_RE, GOOGLE_LINK_HOST_RE, KIND_INFO, PHOTO_NAME_RE, PHOTO_WIDTH, PLACES_CHIPS, PLACES_CHIP_IDS,
  PLACE_ID_RE, PLACE_KINDS, chipIdsFor, chipLabel, kindEmoji, kindForTypes, kindLabel, placeKindsFor,
  toCatalogueCategories,
} from "./places";

describe("chips", () => {
  it("AT16: Eat, Drinks, Coffee", () => {
    const c = ["eat", "drinks", "coffee"];
    expect(placeKindsFor(c)).toEqual(["restaurant", "bar", "cafe"]);
    expect(toCatalogueCategories(c)).toEqual(["food-drink", "chill"]);
  });
  it("AT16: Games, Parks, Museums", () => {
    const c = ["games", "parks", "museums"];
    expect(placeKindsFor(c)).toEqual(["bowling_alley", "arcade", "escape_room", "park", "museum"]);
    expect(toCatalogueCategories(c)).toEqual(["entertainment", "active", "outdoors", "culture"]);
  });
  it("AT16: every catalogue category is reachable", () => {
    expect(new Set(toCatalogueCategories([...PLACES_CHIP_IDS]))).toEqual(new Set(CATEGORY_IDS));
  });
  it("classic ids pass through", () => {
    expect(toCatalogueCategories(["chill", "active", "culture"])).toEqual(["active", "culture", "chill"]);
    expect(toCatalogueCategories(["chill", "nope", "chill"])).toEqual(["chill"]);
  });
  it("chipIdsFor", () => {
    expect(chipIdsFor("classic")).toEqual([...CATEGORY_IDS]);
    expect(chipIdsFor("places")).toEqual([...PLACES_CHIP_IDS]);
  });
});

describe("kindForTypes", () => {
  it("maps types", () => {
    expect(kindForTypes(["japanese_restaurant", "restaurant", "food"], null)).toBe("restaurant");
    expect(kindForTypes(["pub"], null)).toBe("bar");
    expect(kindForTypes(["coffee_shop"], null)).toBe("cafe");
    expect(kindForTypes(["climbing_gym"], null)).toBeNull();
    expect(kindForTypes(["video_arcade"], null)).toBe("arcade");
    expect(kindForTypes(["city_park"], null)).toBe("park");
    expect(kindForTypes(["garden"], null)).toBeNull();
    expect(kindForTypes(["art_gallery"], null)).toBeNull();
  });
  it("uses the search kind", () => {
    expect(kindForTypes(["amusement_center"], null)).toBe("arcade");
    expect(kindForTypes(["amusement_center"], "escape_room")).toBe("escape_room");
    expect(kindForTypes(["tourist_attraction"], null)).toBeNull();
    expect(kindForTypes(["tourist_attraction"], "escape_room")).toBe("escape_room");
    expect(kindForTypes(["bar", "restaurant"], "restaurant")).toBe("restaurant");
    expect(kindForTypes(["bar", "restaurant"], null)).toBe("restaurant");
  });
});

describe("tables", () => {
  it("are complete", () => {
    for (const k of PLACE_KINDS) expect(KIND_INFO[k]).toBeDefined();
    for (const chip of Object.values(PLACES_CHIPS)) for (const k of chip.kinds) expect(PLACE_KINDS).toContain(k);
    expect(PLACE_KINDS.map(kindEmoji)).toEqual(["🍜", "🍸", "☕", "🎳", "🕹️", "🔐", "🌳", "🖼️"]);
    expect(PLACE_KINDS.map(kindLabel)).toEqual(["Restaurant", "Bar", "Café", "Bowling", "Arcade", "Escape room", "Park", "Museum"]);
    expect(KIND_INFO.arcade.includedType).toBe("video_arcade");
    expect(PLACES_CHIP_IDS.map(chipLabel)).toEqual(["Eat", "Drinks", "Coffee", "Games", "Parks", "Museums"]);
  });
});

describe("patterns", () => {
  it("PLACE_ID_RE", () => {
    expect(PLACE_ID_RE.test("ChIJN1t_tDeuEmsRUsoyG83frY4")).toBe(true);
    for (const bad of ["", "a b", "a/b", "a".repeat(301)]) expect(PLACE_ID_RE.test(bad)).toBe(false);
  });
  it("PHOTO_NAME_RE", () => {
    expect(PHOTO_NAME_RE.test("places/ChIJx/photos/AbC-1_2")).toBe(true);
    for (const bad of ["places/x/photos/y/media", "../x", "places/x/photos/"]) expect(PHOTO_NAME_RE.test(bad)).toBe(false);
  });
  it("AVATAR_HOST_RE", () => {
    expect(AVATAR_HOST_RE.test("lh3.googleusercontent.com")).toBe(true);
    for (const bad of ["evil.com", "lh3.googleusercontent.com.evil.com"]) expect(AVATAR_HOST_RE.test(bad)).toBe(false);
  });
  it("GOOGLE_LINK_HOST_RE", () => {
    for (const ok of ["maps.google.com", "www.google.com", "google.com"]) expect(GOOGLE_LINK_HOST_RE.test(ok)).toBe(true);
    for (const bad of ["google.com.evil.com", "notgoogle.com"]) expect(GOOGLE_LINK_HOST_RE.test(bad)).toBe(false);
  });
  it("PHOTO_WIDTH", () => {
    expect(PHOTO_WIDTH).toEqual({ card: 800, row: 200, avatar: 64 });
  });
});
