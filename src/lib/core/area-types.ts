// Google place types that make a typed area acceptable or too precise. Client-safe (no Node
// imports): the area suggestions in the browser filter by these lists too.
export const AREA_ACCEPTED_TYPES = [
  "locality", "postal_town", "sublocality", "sublocality_level_1", "sublocality_level_2",
  "sublocality_level_3", "sublocality_level_4", "sublocality_level_5", "neighborhood",
  "administrative_area_level_2", "administrative_area_level_3", "colloquial_area",
] as const;
export const AREA_PRECISE_TYPES = [
  "street_address", "route", "intersection", "premise", "subpremise", "establishment",
  "point_of_interest", "postal_code", "plus_code", "street_number",
] as const;
