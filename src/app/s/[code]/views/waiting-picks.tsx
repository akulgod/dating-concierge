import { RefreshPoller } from "./refresh-poller";
import { ScreenHeader } from "./ui";

// Shown after you've picked, until your cards exist. Nothing here concerns
// anyone else (R4); the poller swaps this for the first card.
export function WaitingPicksView() {
  return (
    <div className="flex w-full flex-col items-center gap-6" data-view="waiting_picks">
      <ScreenHeader emoji="⏳" title="Getting your cards ready…" />
      <RefreshPoller />
    </div>
  );
}
