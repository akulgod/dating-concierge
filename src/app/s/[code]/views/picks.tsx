import { ScreenHeader } from "./ui";
import { PicksForm } from "./picks-form";

export function PicksView({ code }: { code: string }) {
  return (
    <div className="flex w-full flex-col items-center gap-6" data-view="picks">
      <ScreenHeader
        emoji="✨"
        title="What are you up for?"
        subtitle="Pick at least 3. You'll only swipe on a handful of ideas."
      />
      <PicksForm code={code} />
    </div>
  );
}
