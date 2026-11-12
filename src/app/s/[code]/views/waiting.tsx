import { RefreshPoller } from "./refresh-poller";
import { ShareControls } from "./share-controls";
import { Emoji } from "./ui";

export function WaitingView({ code, guestJoined }: { code: string; guestJoined: boolean }) {
  return (
    <>
      <Emoji>⏳</Emoji>
      <h1 className="text-2xl font-bold">Nice. Waiting for the other person to finish…</h1>
      {!guestJoined && (
        <>
          <p className="text-foreground/70">They haven&apos;t joined yet. Send them the link:</p>
          <ShareControls code={code} showStart={false} />
        </>
      )}
      <RefreshPoller />
    </>
  );
}
