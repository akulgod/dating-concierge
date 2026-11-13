import { RefreshPoller } from "./refresh-poller";
import { ShareControls } from "./share-controls";
import { ScreenHeader } from "./ui";

export function WaitingView({ code, guestJoined }: { code: string; guestJoined: boolean }) {
  return (
    <>
      <ScreenHeader
        emoji="⏳"
        title="Nice. Waiting for the other person to finish…"
        subtitle={guestJoined ? undefined : "They haven't joined yet. Send them the link:"}
      />
      {!guestJoined && <ShareControls code={code} showStart={false} />}
      <RefreshPoller />
    </>
  );
}
