import type { DeckActivity } from "@/lib/db/swipes";

// Full class literals so Tailwind sees them.
const ART: Record<string, string> = {
  "food-drink": "from-cat-food-from to-cat-food-to",
  entertainment: "from-cat-entertainment-from to-cat-entertainment-to",
  active: "from-cat-active-from to-cat-active-to",
  outdoors: "from-cat-outdoors-from to-cat-outdoors-to",
  culture: "from-cat-culture-from to-cat-culture-to",
  chill: "from-cat-chill-from to-cat-chill-to",
};

const ART_FALLBACK = "from-surface-sunken to-line-strong";

export function categoryArt(category: string): string {
  return `bg-linear-135 ${ART[category] ?? ART_FALLBACK}`;
}

// Temporary alias so results.tsx keeps building until T05; T09 deletes it.
export const GRADIENTS = ART;

const LABELS: Record<string, string> = {
  "food-drink": "Food & drink",
  entertainment: "Entertainment",
  active: "Active",
  outdoors: "Outdoors",
  culture: "Culture",
  chill: "Chill",
};

export function Chip({ category }: { category: string }) {
  return (
    <span className="w-fit rounded-pill bg-surface-sunken px-3 py-1 text-caption text-ink">
      {LABELS[category] ?? category}
    </span>
  );
}

export function ActivityCard({ activity }: { activity: DeckActivity }) {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-card bg-surface-raised text-left text-ink shadow-(--shadow-card) ring-1 ring-line">
      <div
        className={`flex min-h-30 flex-1 items-center justify-center ${categoryArt(activity.category)}`}
      >
        <span aria-hidden className="text-8xl leading-none">
          {activity.emoji}
        </span>
      </div>
      <div className="flex flex-col gap-2 p-5">
        <h2 className="text-card-title">{activity.title}</h2>
        <Chip category={activity.category} />
        <p className="text-body text-ink-muted">{activity.blurb}</p>
      </div>
    </div>
  );
}
