import { Emoji } from "./ui";
import { PicksForm } from "./picks-form";

export function PicksView({ code }: { code: string }) {
  return (
    <div className="flex w-full flex-col items-center gap-6" data-view="picks">
      <Emoji>✨</Emoji>
      <h1 className="text-3xl font-semibold tracking-tight">What are you up for?</h1>
      <p className="text-lg text-foreground/70">Pick at least 3. You&apos;ll only swipe on a handful of ideas.</p>
      <PicksForm code={code} />
    </div>
  );
}
