import "server-only";
import { db } from "./client";

export type CatalogueActivity = {
  id: string;
  slug: string;
  title: string;
  category: string;
  blurb: string;
  position: number;
  active: boolean;
};

export async function listActiveCatalogue(): Promise<CatalogueActivity[]> {
  const { data, error } = await db()
    .from("activities")
    .select("id, slug, title, category, blurb, position, active")
    .eq("active", true)
    .order("position");
  if (error) throw error;
  return data;
}
