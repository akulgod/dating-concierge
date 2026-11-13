import { RefreshPoller } from "./refresh-poller";
import { ShareControls } from "./share-controls";
import { ScreenHeader } from "./ui";

// Shown after you've picked, until the deck exists. Nothing here reveals the
// other person's picks (R17); the poller swaps this for the first card.
export function WaitingPicksView({ code, guestJoined }: { code: string; guestJoined: boolean }) {
  return (
    <div className="flex w-full flex-col items-center gap-6" data-view="waiting_picks">
      <ScreenHeader
        emoji="⏳"
        title={
          guestJoined
            ? "Nice. Waiting for the other person to pick…"
            : "Nice. Now send this to the person you're deciding with."
        }
      />
      {!guestJoined && <ShareControls code={code} showStart={false} />}
      <RefreshPoller />
    </div>
  );
}
