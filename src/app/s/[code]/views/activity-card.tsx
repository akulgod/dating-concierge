import type { DeckActivity } from "@/lib/db/swipes";

// Full class literals so Tailwind sees them.
const ART: Record<string, string> = {
  "food-drink": "art-food-drink",
  entertainment: "art-entertainment",
  active: "art-active",
  outdoors: "art-outdoors",
  culture: "art-culture",
  chill: "art-chill",
};

export function categoryArt(category: string): string {
  return ART[category] ?? "art-neutral";
}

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
    <div className="flex h-full w-full flex-col overflow-hidden rounded-card bg-surface-raised text-left text-ink shadow-(--shadow-card)">
      <div
        className={`flex min-h-30 flex-1 items-center justify-center ${categoryArt(activity.category)}`}
      >
        <span aria-hidden className="text-8xl leading-none">
          {activity.emoji}
        </span>
      </div>
      <div className="flex flex-col gap-2 p-6">
        <h2 className="text-card-title">{activity.title}</h2>
        <Chip category={activity.category} />
        <p className="text-body text-ink-muted">{activity.blurb}</p>
      </div>
    </div>
  );
}
