import type { DeckActivity } from "@/lib/db/swipes";

export const GRADIENTS: Record<string, string> = {
  "food-drink": "from-orange-400 to-pink-500",
  entertainment: "from-violet-500 to-fuchsia-500",
  active: "from-lime-400 to-emerald-500",
  outdoors: "from-sky-400 to-teal-500",
  culture: "from-indigo-500 to-sky-400",
  chill: "from-amber-300 to-rose-400",
};

const LABELS: Record<string, string> = {
  "food-drink": "Food & drink",
  entertainment: "Entertainment",
  active: "Active",
  outdoors: "Outdoors",
  culture: "Culture",
  chill: "Chill",
};

export function ActivityCard({ activity }: { activity: DeckActivity }) {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-3xl bg-background text-left shadow-xl ring-1 ring-foreground/10">
      <div
        className={`flex flex-1 items-center justify-center bg-gradient-to-br ${GRADIENTS[activity.category] ?? "from-zinc-300 to-zinc-500"}`}
      >
        <span aria-hidden className="text-8xl">
          {activity.emoji}
        </span>
      </div>
      <div className="flex flex-col gap-2 p-5">
        <h2 className="text-2xl font-bold">{activity.title}</h2>
        <span className="w-fit rounded-full bg-foreground/10 px-3 py-1 text-xs font-medium">
          {LABELS[activity.category] ?? activity.category}
        </span>
        <p className="text-foreground/70">{activity.blurb}</p>
      </div>
    </div>
  );
}
