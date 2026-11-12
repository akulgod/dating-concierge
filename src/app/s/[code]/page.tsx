import { Suspense } from "react";
import { getDeckActivities } from "@/lib/db/swipes";
import { loadSessionView } from "@/lib/session-view";
import { ExpiredView, FullView, NotFoundView } from "./views/dead-end";
import { JoinView } from "./views/join";
import { ResultsView } from "./views/results";
import { ShareView } from "./views/share";
import { SwipeView } from "./views/swipe";
import { WaitingView } from "./views/waiting";

// /s/[code]: every link state renders here. resolveView (via loadSessionView)
// decides which screen; nothing below loads data for a view it didn't grant.
// Each view lives in its own file under views/, so tasks don't collide here.
//
// Caching: the cookie, params and DB reads happen at request time inside the
// Suspense boundary (Cache Components requires it). There is deliberately no
// 'use cache' / 'use cache: private' on this route: each view is per-person
// and must never be cached or shared. next.config.ts also sets no-store.

export default function SessionPage({ params, searchParams }: PageProps<"/s/[code]">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <Suspense fallback={<p className="text-foreground/60">Loading…</p>}>
          <SessionScreen params={params} searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function SessionScreen({
  params,
  searchParams,
}: {
  params: PageProps<"/s/[code]">["params"];
  searchParams: PageProps<"/s/[code]">["searchParams"];
}) {
  const { code } = await params;
  const { swipe } = await searchParams;
  const state = await loadSessionView(code, { skipShare: swipe === "1" });

  switch (state.view) {
    case "not_found":
      return <NotFoundView />;
    case "expired":
      return <ExpiredView />;
    case "full":
      return <FullView />;
    case "join":
      return <JoinView code={code} />;
    case "share":
      return <ShareView code={code} />;
    case "swipe": {
      const { deck } = state.session;
      const cards = await getDeckActivities(deck.slice(state.cardIndex));
      return <SwipeView code={code} cards={cards} total={deck.length} startIndex={state.cardIndex} />;
    }
    case "waiting":
      return <WaitingView />;
    case "results":
      return <ResultsView />;
  }
}
