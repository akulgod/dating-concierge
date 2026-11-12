export const CATEGORY_IDS = ["food-drink", "entertainment", "active", "outdoors", "culture", "chill"] as const;
export type Category = (typeof CATEGORY_IDS)[number];
