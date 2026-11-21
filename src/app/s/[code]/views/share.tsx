import { ScreenHeader } from "./ui";
import { ShareControls } from "./share-controls";

export function ShareView({ code, sharedDeck, area }: { code: string; sharedDeck: boolean; area: string | null }) {
  return (
    <div className="flex w-full flex-col items-center gap-6" data-view="share">
      <ScreenHeader
        emoji="💌"
        title="Send this to the person you're deciding with."
        subtitle="Or start now. They can join whenever."
      />
      {area && <p className="text-body text-ink-muted">Ideas around {area}</p>}
      <ShareControls code={code} startLabel={sharedDeck ? "Start swiping" : "Start"} />
    </div>
  );
}
