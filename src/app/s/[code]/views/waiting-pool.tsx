import { NUDGE_PICKED_MESSAGE } from "@/lib/core/nudge";
import { NudgeButton } from "./nudge-button";
import { RefreshPoller } from "./refresh-poller";
import { ShareControls } from "./share-controls";
import { ScreenHeader } from "./ui";

// Shown to whoever has picked while the shared cards aren't ready. It knows
// only whether the guest joined; nothing about the other person's progress.
export function WaitingPoolView({ code, guestJoined, area }: { code: string; guestJoined: boolean; area: string | null }) {
  if (!guestJoined) {
    return (
      <div className="flex w-full flex-col items-center gap-6" data-view="waiting_pool">
        <ScreenHeader
          emoji="✅"
          title="Nice, you've picked. Now send this to the person you're deciding with."
          subtitle="Your cards appear once they've picked too. Come back to this link on this browser."
        />
        {area && <p className="text-body text-ink-muted">Ideas around {area}</p>}
        <ShareControls code={code} showStart={false} />
        <RefreshPoller />
      </div>
    );
  }
  return (
    <div className="flex w-full flex-col items-center gap-6" data-view="waiting_pool">
      <ScreenHeader emoji="✅" title="Nice, you've picked." subtitle="They haven't finished yet." />
      <p className="text-body text-ink-muted">{"Your cards appear once they've picked too. Come back to this link on this browser."}</p>
      {area && <p className="text-body text-ink-muted">Ideas around {area}</p>}
      <NudgeButton code={code} label="Nudge them" message={NUDGE_PICKED_MESSAGE} variant="primary" />
      <RefreshPoller />
    </div>
  );
}
