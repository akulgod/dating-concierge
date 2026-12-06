export type MarkKind = "landing" | "match" | "still";

const MARK: Record<MarkKind, string> = {
  landing: "tide-mark mb-2 size-37 motion-safe:animate-morph",
  match: "tide-mark size-22 motion-safe:animate-mark-in",
  still: "tide-mark size-22",
};

// Decorative, not a logo. CSS-only, so the reveal plays when the element mounts and not on re-renders.
export function TideMark({ kind }: { kind: MarkKind }) {
  return <div aria-hidden className={MARK[kind]} />;
}
