import { StartButton } from "@/app/start-button";
import type { DeckActivity } from "@/lib/db/swipes";
import { NUDGE_RESULTS_MESSAGE } from "@/lib/core/nudge";
import { categoryArt } from "./activity-card";
import { NudgeButton } from "./nudge-button";
import { ScreenHeader } from "./ui";

function ActivityRows({ items }: { items: DeckActivity[] }) {
  return (
    <ul className="flex w-full flex-col gap-3">
      {items.map((a) => (
        <li
          key={a.id}
          className="flex items-center gap-4 rounded-md bg-surface-sunken p-3 text-left text-ink"
        >
          <span
            aria-hidden
            className={`flex size-14 shrink-0 items-center justify-center rounded-tile text-3xl leading-none ${categoryArt(a.category)}`}
          >
            {a.emoji}
          </span>
          <div className="min-w-0">
            <p className="text-row-title">{a.title}</p>
            <p className="text-body-sm text-ink-muted">{a.blurb}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ResultsView({
  code,
  matches,
  nearMisses,
  nudge,
}: {
  code: string;
  matches: DeckActivity[];
  nearMisses: DeckActivity[];
  nudge: boolean;
}) {
  if (matches.length > 0) {
    return (
      <>
        <ScreenHeader emoji="🎉" title="You both said yes to:" />
        <ActivityRows items={matches} />
        {nudge && (
          <NudgeButton
            code={code}
            label="Tell them the results are in"
            message={NUDGE_RESULTS_MESSAGE}
            variant="secondary"
          />
        )}
        <StartButton label="Start a new one" variant="secondary" />
      </>
    );
  }
  return (
    <>
      <ScreenHeader
        emoji="🤏"
        title="No perfect match this time."
        subtitle={
          nearMisses.length > 0
            ? "You were close on these:"
            : "You didn't overlap on anything this time. Fresh deck?"
        }
      />
      {nearMisses.length > 0 && (
        <>
          <ActivityRows items={nearMisses} />
          <p className="text-body-sm text-ink-muted">
            One of you liked each of these.
          </p>
        </>
      )}
      {nudge && (
        <NudgeButton
          code={code}
          label="Tell them the results are in"
          message={NUDGE_RESULTS_MESSAGE}
          variant="secondary"
        />
      )}
      <StartButton label="Swipe again" />
    </>
  );
}
