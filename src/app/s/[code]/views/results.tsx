import { StartButton } from "@/app/start-button";
import type { DeckActivity } from "@/lib/db/swipes";
import { GRADIENTS } from "./activity-card";
import { Emoji } from "./ui";

function ActivityRows({ items }: { items: DeckActivity[] }) {
  return (
    <ul className="flex w-full flex-col gap-3">
      {items.map((a) => (
        <li key={a.id} className="flex items-center gap-4 rounded-2xl bg-foreground/5 p-3 text-left">
          <span
            aria-hidden
            className={`flex size-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-3xl ${GRADIENTS[a.category] ?? "from-zinc-300 to-zinc-500"}`}
          >
            {a.emoji}
          </span>
          <div className="min-w-0">
            <p className="font-semibold">{a.title}</p>
            <p className="text-sm text-foreground/70">{a.blurb}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ResultsView({ matches, nearMisses }: { matches: DeckActivity[]; nearMisses: DeckActivity[] }) {
  if (matches.length > 0) {
    return (
      <>
        <Emoji>🎉</Emoji>
        <h1 className="text-2xl font-bold">You both said yes to:</h1>
        <ActivityRows items={matches} />
        <StartButton label="Start a new one" variant="secondary" />
      </>
    );
  }
  return (
    <>
      <Emoji>🤏</Emoji>
      <h1 className="text-2xl font-bold">No perfect match this time.</h1>
      {nearMisses.length > 0 ? (
        <>
          <p className="text-foreground/70">You were close on these:</p>
          <ActivityRows items={nearMisses} />
          <p className="text-sm text-foreground/50">One of you liked each of these.</p>
        </>
      ) : (
        <p className="text-foreground/70">You didn&apos;t overlap on anything this time. Fresh deck?</p>
      )}
      <StartButton label="Swipe again" />
    </>
  );
}
