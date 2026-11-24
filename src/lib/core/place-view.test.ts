import { describe, expect, it, vi } from "vitest";
import type { PlaceDetails } from "./places";
import {
  PlaceViewSchema, mapsUrl, normaliseGoogleUrl, photoSrc, placeDeckActivity, toPlaceView, wantedPlaceIds, type PhotoUrlFn,
} from "./place-view";

const ref = { id: "c1", placeId: "ChIJabc", kind: "restaurant" as const };
const photo = {
  name: "places/ChIJabc/photos/ph1",
  authorName: "Asha",
  authorUri: "//maps.google.com/maps/contrib/101",
  authorPhotoUri: "//lh3.googleusercontent.com/a-/xyz=s128-c",
  googleMapsUri: "https://maps.google.com/?cid=1&photo=1",
};
const full: PlaceDetails = {
  id: "ChIJabc", name: "Vaishali", shortArea: "Koregaon Park", rating: 4.5, ratingCount: 1203, priceLevel: 2, priceCurrency: "INR", photo,
};
const photoUrl: PhotoUrlFn = (size, r) => "/s/Code123456/photo/c1?t=" + size + ":" + r.length;
const card = { photo: "card" as const, photoUrl };
const d = (over: Partial<PlaceDetails>): PlaceDetails => ({ ...full, ...over });
const dp = (over: Partial<NonNullable<PlaceDetails["photo"]>>): PlaceDetails => d({ photo: { ...photo, ...over } });
const view = (det: PlaceDetails | null, o: { photo: "card" | "row" | "none"; photoUrl: PhotoUrlFn } = card) => toPlaceView(ref, det, o);

describe("place-view", () => {
  it("AT32: full card", () => {
    const v = view(full);
    expect(v).toMatchObject({
      status: "ok", name: "Vaishali", shortArea: "Koregaon Park", rating: "4.5 ★ (1,203)",
      price: { text: "₹₹", label: "Price level 2 of 4" },
    });
    if (v.status !== "ok") throw new Error();
    expect(v.photo!.src.startsWith("/s/")).toBe(true);
    expect(v.photo!.credit.name).toBe("Asha");
    expect(v.photo!.credit.profileUrl).toBe("https://maps.google.com/maps/contrib/101");
    expect(v.photo!.credit.avatarSrc!.startsWith("/s/")).toBe(true);
    expect(v.photo!.viewUrl).toBe(photo.googleMapsUri);
  });

  it("AT32: currency", () => {
    const price = (c: string | null) => (view(d({ priceCurrency: c })) as { price: { text: string } }).price.text;
    expect(price("GBP")).toBe("££");
    expect(price(null)).toBe("$$");
    expect(price("inr")).toBe("$$");
    expect(price("XYZ")).toBe("$$");
  });

  it("AT32: no rating / no price", () => {
    const v = (o: Partial<PlaceDetails>) => view(d(o)) as { rating: string | null; price: unknown };
    expect(v({ rating: null }).rating).toBeNull();
    expect(v({ priceLevel: null }).price).toBeNull();
    for (const r of [0, 6, NaN]) expect(v({ rating: r }).rating).toBeNull();
    for (const c of [-1, 2.5]) expect(v({ rating: 4, ratingCount: c }).rating).toBe("4.0 ★");
  });

  it("AT32: photo fallbacks → emoji tile", () => {
    const cases: PlaceDetails[] = [
      d({ photo: null }),
      dp({ authorName: "  " }),
      dp({ authorUri: null }),
      dp({ authorUri: "http://x" }),
      dp({ authorUri: "https://evil.com/x" }),
      dp({ googleMapsUri: null }),
      dp({ name: "places/OTHER/photos/ph1" }),
      dp({ name: "../../x" }),
      dp({ name: "places/ChIJabc/photos/" + "a".repeat(1001 - "places/ChIJabc/photos/".length) }),
    ];
    for (const c of cases) {
      const v = view(c);
      expect(v.status).toBe("ok");
      expect((v as { photo: unknown }).photo).toBeNull();
    }
    const ok = dp({ name: "places/ChIJabc/photos/" + "a".repeat(1000 - "places/ChIJabc/photos/".length) });
    expect((view(ok) as { photo: unknown }).photo).not.toBeNull();
    const nullUrl = view(full, { photo: "card", photoUrl: () => null });
    expect(nullUrl.status).toBe("ok");
    expect((nullUrl as { photo: unknown }).photo).toBeNull();
  });

  it("A12: row photo has no avatar", () => {
    const fn = vi.fn(photoUrl);
    const v = view(full, { photo: "row", photoUrl: fn }) as { photo: { credit: { avatarSrc: string | null } } };
    expect(v.photo.credit.avatarSrc).toBeNull();
    expect(fn.mock.calls.map((c) => c[0])).toEqual(["row"]);
  });

  it("A4: near-miss row has no photo", () => {
    const fn = vi.fn(photoUrl);
    expect((view(full, { photo: "none", photoUrl: fn }) as { photo: unknown }).photo).toBeNull();
    expect(fn).not.toHaveBeenCalled();
  });

  it("avatar only from an allowed host", () => {
    const v = view(dp({ authorPhotoUri: "https://evil.com/a.png" })) as { photo: { credit: { avatarSrc: unknown } } };
    expect(v.photo).not.toBeNull();
    expect(v.photo.credit.avatarSrc).toBeNull();
  });

  it("AT55: couldn't load", () => {
    const expected = {
      id: "c1", kind: "restaurant", label: "Restaurant", emoji: "🍜", art: "food-drink", mapsUrl: mapsUrl("ChIJabc", "restaurant"), status: "unavailable",
    };
    expect(view(null)).toEqual(expected);
    expect(view(d({ name: "  " }))).toEqual(expected);
  });

  it("AT36: Maps URL", () => {
    const u = mapsUrl("ChIJ+/x", "cafe");
    expect(u.startsWith("https://www.google.com/maps/search/?api=1&query=Caf%C3%A9")).toBe(true);
    expect(u).toContain("query_place_id=ChIJ%2B%2Fx");
    expect(u).not.toMatch(/\/s\/|code|session/);
    expect(view(full).mapsUrl).toBe(view(null).mapsUrl);
  });

  it("AT41/R26: no Google refs in a view", () => {
    const json = JSON.stringify(view(full));
    for (const bad of ["googleusercontent", "googleapis", "places/ChIJabc/photos"]) expect(json).not.toContain(bad);
    expect(json.replaceAll("query_place_id=ChIJabc", "")).not.toContain("ChIJabc");
  });

  it("PlaceViewSchema", () => {
    const ok = view(full);
    expect(PlaceViewSchema.safeParse(JSON.parse(JSON.stringify(ok))).success).toBe(true);
    expect(PlaceViewSchema.safeParse(view(null)).success).toBe(true);
    expect(PlaceViewSchema.safeParse({ ...ok, extra: 1 }).success).toBe(false);
    const bad = JSON.parse(JSON.stringify(ok));
    bad.photo.src = "https://lh3.googleusercontent.com/x";
    expect(PlaceViewSchema.safeParse(bad).success).toBe(false);
    expect(PlaceViewSchema.safeParse({ ...ok, status: "other" }).success).toBe(false);
  });

  it("normaliseGoogleUrl", () => {
    expect(normaliseGoogleUrl("//maps.google.com/x")).toBe("https://maps.google.com/x");
    for (const bad of ["https://x.com/a b", "javascript:alert(1)", "http://maps.google.com", "https://x.com/" + "a".repeat(490), null, 42 as unknown as string]) {
      expect(normaliseGoogleUrl(bad)).toBeNull();
    }
  });

  it("placeDeckActivity", () => {
    expect(placeDeckActivity(ref)).toEqual({ id: "c1", title: "Restaurant", category: "food-drink", emoji: "🍜", blurb: "" });
  });

  it("photoSrc", () => {
    expect(photoSrc("AbcDef1234", "uuid", "tok")).toBe("/s/AbcDef1234/photo/uuid?t=tok");
  });

  it("AT54: wantedPlaceIds", () => {
    const ids = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"];
    expect(wantedPlaceIds(ids, 2, new Set(["c3", "c4"]))).toEqual([]);
    expect(wantedPlaceIds(ids, 3, new Set(["c3", "c4"]))).toEqual(["c5"]);
    expect(wantedPlaceIds(ids, 3, new Set(["c3", "c4", "c5"]))).toEqual([]);
    expect(wantedPlaceIds(ids, 7, new Set())).toEqual(["c8"]);
    expect(wantedPlaceIds(ids, 8, new Set())).toEqual([]);
  });

  it("AT22: hours never reach a view", () => {
    const v = view({ ...full, hours: { current: null, regular: { periods: [] } } });
    expect("hours" in v).toBe(false);
    expect(PlaceViewSchema.safeParse({ ...v, hours: {} }).success).toBe(false);
  });
});
