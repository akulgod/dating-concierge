import { NUDGE_DONE_MESSAGE } from "@/lib/core/nudge";
import { NudgeButton } from "./nudge-button";
import { RefreshPoller } from "./refresh-poller";
import { ShareControls } from "./share-controls";
import { ScreenHeader } from "./ui";

export function WaitingView({ code, guestJoined }: { code: string; guestJoined: boolean }) {
  if (!guestJoined) {
    return (
      <div className="flex w-full flex-col items-center gap-6" data-view="waiting">
        <ScreenHeader
          emoji="✅"
          title="You're done. Now send this to the person you're deciding with."
          subtitle="Come back to this link on this browser to see what you both liked."
        />
        <ShareControls code={code} showStart={false} />
        <RefreshPoller />
      </div>
    );
  }
  return (
    <div className="flex w-full flex-col items-center gap-6" data-view="waiting">
      <ScreenHeader emoji="✅" title="You're done." subtitle="They haven't finished yet." />
      <p className="text-body text-ink-muted">Come back to this link on this browser to see what you both liked.</p>
      <NudgeButton code={code} label="Nudge them" message={NUDGE_DONE_MESSAGE} variant="primary" />
      <RefreshPoller />
    </div>
  );
}
