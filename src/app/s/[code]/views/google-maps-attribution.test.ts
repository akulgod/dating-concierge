import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SNAPSHOT = new URL("../../../../../.claude/features/design-system/reference/assets/google-maps/", import.meta.url);
const PUBLIC = new URL("../../../../../public/google-maps/", import.meta.url);
const PLAIN = ["GoogleMaps_Logo_Gray.svg", "GoogleMaps_Logo_White.svg"];
const attribution = readFileSync(new URL("./google-maps-attribution.tsx", import.meta.url), "utf8");
const photo = readFileSync(new URL("./place-photo.tsx", import.meta.url), "utf8");

describe("Google Maps attribution parts", () => {
  it("AT56: logo files are self-hosted and unmodified", () => {
    for (const f of PLAIN) {
      expect(readFileSync(new URL(f, PUBLIC)).equals(readFileSync(new URL(f, SNAPSHOT)))).toBe(true);
    }
  });

  it("AT56: only the plain logo is shipped", () => {
    expect(readdirSync(PUBLIC).sort()).toEqual(PLAIN);
    expect(attribution).not.toContain("Outline");
    expect(attribution).not.toContain("variant");
  });

  it("AT56: logo markup", () => {
    for (const s of [
      'alt="Google Maps"',
      "<picture",
      "<source",
      'media="(prefers-color-scheme: dark)"',
      'srcSet="/google-maps/GoogleMaps_Logo_White.svg"',
      'src="/google-maps/GoogleMaps_Logo_Gray.svg"',
      "height={18}",
      "px-2.5",
      "pt-2.5",
      "pb-1.25",
    ]) {
      expect(attribution).toContain(s);
    }
  });

  it("AT56: text form", () => {
    for (const s of ['translate="no"', "whitespace-nowrap", "text-attribution", ">Google Maps<"]) {
      expect(attribution).toContain(s);
    }
  });

  it("AT56: photo credit", () => {
    expect(attribution).toContain("Photo: ");
    expect(attribution).toContain("View photo");
    expect(attribution).toContain("showAvatar && credit.avatarSrc");
  });

  it("AT36/R28: every Google link has no referrer", () => {
    const anchors = attribution.match(/<a\b[\s\S]*?\n\s*>/g) ?? [];
    expect(anchors.length).toBeGreaterThan(0);
    for (const a of anchors) {
      expect(a).toContain('target="_blank"');
      expect(a).toContain('rel="noopener noreferrer"');
      expect(a).toContain('referrerPolicy="no-referrer"');
      expect(a).toContain("e.stopPropagation()");
    }
  });

  it("R26/AT33: no next/image or Google host", () => {
    for (const src of [attribution, photo]) {
      expect(src).not.toMatch(/from ["']next\/image["']/);
      for (const s of ["googleusercontent", "googleapis", "gstatic", "http"]) {
        expect(src).not.toContain(s);
      }
    }
  });

  it("PlacePhoto falls back", () => {
    for (const s of ["onError", 'referrerPolicy="no-referrer"', "categoryArt("]) {
      expect(photo).toContain(s);
    }
  });
});

describe("images inside the swipe card never start a native drag", () => {
  it("every <img> in the photo and attribution parts sets draggable={false}", () => {
    for (const src of [attribution, photo]) {
      const imgs = src.match(/<img\b[^>]*>/g) ?? [];
      expect(imgs.length).toBeGreaterThan(0);
      for (const tag of imgs) expect(tag).toContain("draggable={false}");
    }
  });
});
