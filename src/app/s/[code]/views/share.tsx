import { SaveButton } from "./save-button";
import { ScreenActions, ScreenHeader } from "./ui";
import { ShareControls } from "./share-controls";

export function ShareView({
  code,
  sharedDeck,
  area,
  group,
}: {
  code: string;
  sharedDeck: boolean;
  area: string | null;
  group: boolean;
}) {
  return (
    <div className="flex w-full flex-1 flex-col items-center gap-6" data-view="share">
      <ScreenHeader
        emoji="💌"
        title={group ? "Send this to the people you're deciding with." : "Send this to the person you're deciding with."}
        subtitle="Or start now. They can join whenever."
      />
      {area && <p className="text-body text-ink-muted">Ideas around {area}</p>}
      <ScreenActions>
        <ShareControls code={code} startLabel={sharedDeck ? "Start swiping" : "Start"} />
        <SaveButton code={code} />
      </ScreenActions>
    </div>
  );
}
