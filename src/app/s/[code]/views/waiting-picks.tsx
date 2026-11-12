import { RefreshPoller } from "./refresh-poller";
import { ShareControls } from "./share-controls";
import { Emoji } from "./ui";

// Shown after you've picked, until the deck exists. Nothing here reveals the
// other person's picks (R17); the poller swaps this for the first card.
export function WaitingPicksView({ code, guestJoined }: { code: string; guestJoined: boolean }) {
  return (
    <div className="flex w-full flex-col items-center gap-6" data-view="waiting_picks">
      <Emoji>⏳</Emoji>
      {guestJoined ? (
        <h1 className="text-2xl font-bold">Nice. Waiting for the other person to pick…</h1>
      ) : (
        <>
          <h1 className="text-2xl font-bold">Nice. Now send this to the person you&apos;re deciding with.</h1>
          <ShareControls code={code} showStart={false} />
        </>
      )}
      <RefreshPoller />
    </div>
  );
}
