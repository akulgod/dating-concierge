export const MAX_TEXT_MATCHES = 5;

export const STOP_WORDS: ReadonlySet<string> = new Set([
  "something", "anything", "nothing", "everything", "maybe", "with", "some",
  "really", "like", "want", "would", "could", "should", "night", "tonight",
  "today", "tomorrow", "together", "that", "this", "just", "then", "than",
  "what", "have", "into", "from", "they", "them", "were", "your", "ours",
  "also", "very", "more", "much", "kind", "sort", "thing", "things", "stuff",
  "else", "about", "please", "fancy", "feel", "feeling", "mood", "idea",
  "ideas", "time", "weekend", "evening", "afternoon", "morning",
]);

/** Lowercase, drop short and stop words, strip one trailing "s". */
function normalise(word: string): string | null {
  const w = word.toLowerCase();
  if (w.length < 4 || STOP_WORDS.has(w)) return null;
  return w.endsWith("s") ? w.slice(0, -1) : w;
}

function words(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.split(/[^\p{L}\p{N}]+/u)) {
    if (!raw) continue;
    const n = normalise(raw);
    if (n) out.add(n);
  }
  return out;
}

/**
 * Fallback when the model is unavailable: activities whose title shares a
 * whole (normalised) word with the text. Position order, at most 5.
 */
export function matchFreeText(
  text: string,
  activities: readonly { id: string; title: string; position: number }[],
): string[] {
  const textWords = words(text);
  if (textWords.size === 0) return [];
  return [...activities]
    .sort((a, b) => a.position - b.position)
    .filter((a) => [...words(a.title)].some((w) => textWords.has(w)))
    .slice(0, MAX_TEXT_MATCHES)
    .map((a) => a.id);
}
