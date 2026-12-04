import { NUDGE_PICKED_MESSAGE } from "@/lib/core/nudge";
import { everyonePicked, type Progress } from "@/lib/core/session-state";
import { GroupProgress } from "./group-progress";
import { NudgeButton } from "./nudge-button";
import { RefreshPoller } from "./refresh-poller";
import { ShareControls } from "./share-controls";
import { SaveButton } from "./save-button";
import { ScreenActions, ScreenHeader } from "./ui";

// Shown to whoever has picked while the shared cards aren't ready. It knows
// only whether the group is full (and, for groups, the progress); nothing about
// anyone's individual progress.
export function WaitingPoolView({ code, full, group, progress, area }: { code: string; full: boolean; group: boolean; progress: Progress | null; area: string | null }) {
  if (!full) {
    return (
      <div className="flex w-full flex-1 flex-col items-center gap-6" data-view="waiting_pool">
        <ScreenHeader
          emoji="✅"
          title={
            group
              ? "Nice, you've picked. Now send this to the people you're deciding with."
              : "Nice, you've picked. Now send this to the person you're deciding with."
          }
          subtitle={
            group
              ? "Your cards appear once everyone has picked. Come back to this link on this browser."
              : "Your cards appear once they've picked too. Come back to this link on this browser."
          }
        />
        {area && <p className="text-body text-ink-muted">Ideas around {area}</p>}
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
    // Everyone has picked and the pool is just building: no status line, nothing to nudge.
    const allPicked = everyonePicked(progress);
    return (
      <div className="flex w-full flex-1 flex-col items-center gap-6" data-view="waiting_pool">
        <ScreenHeader
          emoji="✅"
          title="Nice, you've picked."
          subtitle={allPicked ? undefined : "Not everyone has picked yet."}
        />
        <p className="text-body text-ink-muted">Your cards appear once everyone has picked. Come back to this link on this browser.</p>
        {area && <p className="text-body text-ink-muted">Ideas around {area}</p>}
        {progress && <GroupProgress progress={progress} />}
        <ScreenActions>
          {!allPicked && <NudgeButton code={code} label="Nudge them" message={NUDGE_PICKED_MESSAGE} variant="primary" />}
          <SaveButton code={code} />
        </ScreenActions>
        <RefreshPoller />
      </div>
    );
  }
  return (
    <div className="flex w-full flex-1 flex-col items-center gap-6" data-view="waiting_pool">
      <ScreenHeader emoji="✅" title="Nice, you've picked." subtitle="They haven't finished yet." />
      <p className="text-body text-ink-muted">{"Your cards appear once they've picked too. Come back to this link on this browser."}</p>
      {area && <p className="text-body text-ink-muted">Ideas around {area}</p>}
      <ScreenActions>
        <NudgeButton code={code} label="Nudge them" message={NUDGE_PICKED_MESSAGE} variant="primary" />
        <SaveButton code={code} />
      </ScreenActions>
      <RefreshPoller />
    </div>
  );
}
