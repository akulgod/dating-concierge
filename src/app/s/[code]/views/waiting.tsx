import { NUDGE_DONE_MESSAGE } from "@/lib/core/nudge";
import type { Progress } from "@/lib/core/session-state";
import { GroupProgress } from "./group-progress";
import { NudgeButton } from "./nudge-button";
import { RefreshPoller } from "./refresh-poller";
import { ShareControls } from "./share-controls";
import { SaveButton } from "./save-button";
import { ScreenActions, ScreenHeader } from "./ui";

export function WaitingView({ code, full, group, progress }: { code: string; full: boolean; group: boolean; progress: Progress | null }) {
  if (!full) {
    return (
      <div className="flex w-full flex-1 flex-col items-center gap-6" data-view="waiting">
        <ScreenHeader
          emoji="✅"
          title={
            group
              ? "You're done. Now send this to the people you're deciding with."
              : "You're done. Now send this to the person you're deciding with."
          }
          subtitle={
            group
              ? "Come back to this link on this browser to see the results."
              : "Come back to this link on this browser to see what you both liked."
          }
        />
        {group && progress && <GroupProgress progress={progress} />}
        <ScreenActions>
          <ShareControls code={code} showStart={false} />
          <SaveButton code={code} />
        </ScreenActions>
        <RefreshPoller />
      </div>
    );
  }
  if (group) {
    return (
      <div className="flex w-full flex-1 flex-col items-center gap-6" data-view="waiting">
        <ScreenHeader emoji="✅" title="You're done." subtitle="Not everyone has finished yet." />
        {progress && <GroupProgress progress={progress} />}
        <p className="text-body text-ink-muted">Come back to this link on this browser to see the results.</p>
        <ScreenActions>
          <NudgeButton code={code} label="Nudge them" message={NUDGE_DONE_MESSAGE} variant="primary" />
          <SaveButton code={code} />
        </ScreenActions>
        <RefreshPoller />
      </div>
    );
  }
  return (
    <div className="flex w-full flex-1 flex-col items-center gap-6" data-view="waiting">
      <ScreenHeader emoji="✅" title="You're done." subtitle="They haven't finished yet." />
      <p className="text-body text-ink-muted">Come back to this link on this browser to see what you both liked.</p>
      <ScreenActions>
        <NudgeButton code={code} label="Nudge them" message={NUDGE_DONE_MESSAGE} variant="primary" />
        <SaveButton code={code} />
      </ScreenActions>
      <RefreshPoller />
    </div>
  );
}
