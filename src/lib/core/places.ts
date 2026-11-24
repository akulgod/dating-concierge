import { CATEGORY_IDS, type Category } from "./categories";
import type { PlaceHours } from "./opening-hours";

export const PLACE_KINDS = ["restaurant", "bar", "cafe", "bowling_alley", "arcade", "escape_room", "park", "museum"] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

export type KindInfo = {
  emoji: string;
  label: string;
  art: Category;
  term: string;
  includedType: string | null;
  acceptedTypes: readonly string[];
  searchOnlyTypes: readonly string[];
};

export const KIND_INFO: Record<PlaceKind, KindInfo> = {
  restaurant: { emoji: "🍜", label: "Restaurant", art: "food-drink", term: "restaurant", includedType: "restaurant", acceptedTypes: ["restaurant"], searchOnlyTypes: [] },
  bar: { emoji: "🍸", label: "Bar", art: "food-drink", term: "bar", includedType: "bar", acceptedTypes: ["bar", "pub", "wine_bar"], searchOnlyTypes: [] },
  cafe: { emoji: "☕", label: "Café", art: "chill", term: "cafe", includedType: "cafe", acceptedTypes: ["cafe", "coffee_shop"], searchOnlyTypes: [] },
  bowling_alley: { emoji: "🎳", label: "Bowling", art: "entertainment", term: "bowling alley", includedType: "bowling_alley", acceptedTypes: ["bowling_alley"], searchOnlyTypes: [] },
  arcade: { emoji: "🕹️", label: "Arcade", art: "entertainment", term: "arcade", includedType: "video_arcade", acceptedTypes: ["video_arcade", "amusement_center"], searchOnlyTypes: [] },
  escape_room: { emoji: "🔐", label: "Escape room", art: "entertainment", term: "escape room", includedType: null, acceptedTypes: [], searchOnlyTypes: ["amusement_center", "tourist_attraction"] },
  park: { emoji: "🌳", label: "Park", art: "outdoors", term: "park", includedType: "park", acceptedTypes: ["park", "city_park"], searchOnlyTypes: [] },
  museum: { emoji: "🖼️", label: "Museum", art: "culture", term: "museum", includedType: "museum", acceptedTypes: ["museum"], searchOnlyTypes: [] },
};

export const PLACES_CHIP_IDS = ["eat", "drinks", "coffee", "games", "parks", "museums"] as const;
export type PlacesChipId = (typeof PLACES_CHIP_IDS)[number];

export const PLACES_CHIPS: Record<PlacesChipId, { label: string; kinds: readonly PlaceKind[]; fallback: readonly Category[] }> = {
  eat: { label: "Eat", kinds: ["restaurant"], fallback: ["food-drink"] },
  drinks: { label: "Drinks", kinds: ["bar"], fallback: ["food-drink"] },
  coffee: { label: "Coffee", kinds: ["cafe"], fallback: ["chill"] },
  games: { label: "Games", kinds: ["bowling_alley", "arcade", "escape_room"], fallback: ["entertainment", "active"] },
  parks: { label: "Parks", kinds: ["park"], fallback: ["outdoors"] },
  museums: { label: "Museums", kinds: ["museum"], fallback: ["culture"] },
};

export const CHIP_SETS = ["classic", "places"] as const;
export type ChipSet = (typeof CHIP_SETS)[number];

export function chipIdsFor(chipSet: ChipSet): readonly string[] {
  return chipSet === "classic" ? CATEGORY_IDS : PLACES_CHIP_IDS;
}

const isPlacesChip = (id: string): id is PlacesChipId => (PLACES_CHIP_IDS as readonly string[]).includes(id);
const isCategory = (id: string): id is Category => (CATEGORY_IDS as readonly string[]).includes(id);

export function placeKindsFor(chips: readonly string[]): PlaceKind[] {
  const kinds = new Set<PlaceKind>();
  for (const id of chips) if (isPlacesChip(id)) for (const k of PLACES_CHIPS[id].kinds) kinds.add(k);
  return PLACE_KINDS.filter((k) => kinds.has(k));
}

export function toCatalogueCategories(chips: readonly string[]): string[] {
  const cats = new Set<string>();
  for (const id of chips) {
    if (isPlacesChip(id)) for (const c of PLACES_CHIPS[id].fallback) cats.add(c);
    else if (isCategory(id)) cats.add(id);
  }
  return CATEGORY_IDS.filter((c) => cats.has(c));
}

export function kindForTypes(types: readonly string[], searchKind: PlaceKind | null): PlaceKind | null {
  const has = (list: readonly string[]) => list.some((t) => types.includes(t));
  if (searchKind) {
    const info = KIND_INFO[searchKind];
    if (has(info.acceptedTypes) || has(info.searchOnlyTypes)) return searchKind;
  }
  return PLACE_KINDS.find((k) => has(KIND_INFO[k].acceptedTypes)) ?? null;
}

export const kindEmoji = (kind: PlaceKind): string => KIND_INFO[kind].emoji;
export const kindArt = (kind: PlaceKind): Category => KIND_INFO[kind].art;
export const kindLabel = (kind: PlaceKind): string => KIND_INFO[kind].label;
export const chipLabel = (id: PlacesChipId): string => PLACES_CHIPS[id].label;

export const PLACE_ID_RE = /^[A-Za-z0-9_-]{1,300}$/;
// Also at most 1000 characters where used (T01b).
export const PHOTO_NAME_RE = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;
export const AVATAR_HOST_RE = /^lh[3-6]\.googleusercontent\.com$/;
export const GOOGLE_LINK_HOST_RE = /^(?:[a-z0-9-]+\.)*google\.com$/;
export type PhotoSize = "card" | "row" | "avatar";
export const PHOTO_WIDTH: Record<PhotoSize, number> = { card: 800, row: 200, avatar: 64 };

export type Bounds = { south: number; west: number; north: number; east: number };
export type LatLng = { lat: number; lng: number };
/** One Text Search result, held in memory during the pool build only (R19, R29). */
export type RawPlace = {
  id: string;
  name: string | null;
  types: string[];
  location: LatLng | null;
  businessStatus: string | null;
  rating: number | null;
  ratingCount: number | null;
  priceLevel: 1 | 2 | 3 | 4 | null;
};
export type AreaCandidate = { id: string; types: string[]; viewport: Bounds | null };
export type TextSearchRequest = { textQuery: string; includedType: string | null; bounds: Bounds };
/** One Place Details response, used for one response only and never stored (R45). URLs are raw from Google. */
export type PlaceDetails = {
  id: string | null;
  name: string | null;
  shortArea: string | null;
  rating: number | null;
  ratingCount: number | null;
  priceLevel: 1 | 2 | 3 | 4 | null;
  priceCurrency: string | null;
  photo: {
    name: string;
    authorName: string | null;
    authorUri: string | null;
    authorPhotoUri: string | null;
    googleMapsUri: string | null;
  } | null;
  /** Present only when the caller asked for hours; never reaches a PlaceView. */
  hours?: PlaceHours;
};
