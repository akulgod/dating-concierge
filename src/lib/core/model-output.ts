import { z } from "zod";

// No .max(5) on purpose: a longer list is accepted and trimmed by resolveModelIds.
export const ModelOutputSchema = z.strictObject({ ids: z.array(z.string()) });

export const PlacesModelOutputSchema = z.strictObject({ ids: z.array(z.string()), query: z.string() });

const MAX_IDS = 5;

/** Model slugs to at most 5 distinct active activity ids, in the model's order. */
export function resolveModelIds(
  slugs: readonly string[],
  activeCatalogue: readonly { id: string; slug: string }[],
): string[] {
  const bySlug = new Map(activeCatalogue.map((a) => [a.slug, a.id]));
  const out: string[] = [];
  for (const slug of slugs) {
    const id = bySlug.get(slug);
    if (id && !out.includes(id)) out.push(id);
    if (out.length === MAX_IDS) break;
  }
  return out;
}
