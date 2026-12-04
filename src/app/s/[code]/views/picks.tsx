import type { ChipSet } from "@/lib/core/places";
import { ScreenHeader } from "./ui";
import { PicksForm } from "./picks-form";

export function PicksView({
  code,
  chipSet,
  area,
  mixInCount,
}: {
  code: string;
  chipSet: ChipSet;
  area: string | null;
  mixInCount: number;
}) {
  return (
    <div className="flex w-full flex-1 flex-col items-center gap-6" data-view="picks">
      <ScreenHeader
        emoji="✨"
        title="What are you up for?"
        subtitle="Pick at least 3. You'll only swipe on a handful of ideas."
      />
      {area && <p className="text-body text-ink-muted">Ideas around {area}</p>}
      <PicksForm code={code} chipSet={chipSet} mixInCount={mixInCount} />
    </div>
  );
}
