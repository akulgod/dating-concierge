import { Suspense, type ReactNode } from "react";
import { occasionInfo, prefillFrom, summaryLine } from "@/lib/core/setup";
import { placeCardBase, placeDeckActivity } from "@/lib/core/place-view";
import { getPoolCards } from "@/lib/db/pool";
import { getActivitiesInCatalogueOrder, getDeckActivities } from "@/lib/db/swipes";
import { roleForKind, roleForSlug } from "@/lib/core/planner";
import { resultsPlan, wantsHours } from "@/lib/core/results-plan";
import { loadPlaceDetailsViews, loadPlaceViews } from "@/lib/place-view-loader";
import { OWN_SEAT_VALUE } from "@/lib/core/plan-handoff";
import { loadSessionView } from "@/lib/session-view";
import { ExpiredView, FullView, NotFoundView } from "./views/dead-end";
import { JoinView } from "./views/join";
import { MovedView, OwnSeatNotice } from "./views/moved";
import { ResultsView } from "./views/results";
import { PicksView } from "./views/picks";
import { ShareView } from "./views/share";
import { SummaryLine } from "./views/summary-line";
import { SwipeView } from "./views/swipe";
import { WaitingPicksView } from "./views/waiting-picks";
import { WaitingPoolView } from "./views/waiting-pool";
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
        <Suspense fallback={<p className="text-body text-ink-muted">Loading…</p>}>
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
  const { swipe, seat } = await searchParams;
  const state = await loadSessionView(code, { skipShare: swipe === "1" });

  // The setup summary shows to participants on six views only.
  const summary =
    state.view !== "not_found" && state.session.setup ? summaryLine(state.session.setup, state.session.groupSize) : null;
  const withSummary = (el: ReactNode) => (
    <>
      {summary && <SummaryLine text={summary} />}
      {el}
    </>
  );

  const full = state.view !== "not_found" && state.full;
  const kind = state.view !== "not_found" ? state.kind : "pair";

  const ownSeat = seat === OWN_SEAT_VALUE && state.view !== "not_found" && state.caller !== null;
  return (
    <>
      {ownSeat && <OwnSeatNotice />}
      {await renderView()}
    </>
  );

  async function renderView(): Promise<ReactNode> {
  switch (state.view) {
    case "not_found":
      return <NotFoundView />;
    case "expired":
      return <ExpiredView />;
    case "full":
      return <FullView pair={state.session.groupSize === 2} />;
    case "moved":
      return <MovedView occasion={state.session.setup ? occasionInfo(state.session.setup.occasion) : null} />;
    case "join":
      return <JoinView code={code} occasion={state.session.setup ? occasionInfo(state.session.setup.occasion) : null} group={state.session.groupSize >= 3} />;
    case "share":
      return withSummary(<ShareView code={code} sharedDeck={state.session.deck !== null} area={state.area} group={kind === "group"} />);
    case "picks":
      return withSummary(<PicksView code={code} chipSet={state.chipSet} area={state.area} mixInCount={state.session.mixInCount} />);
    case "waiting_picks":
      return withSummary(<WaitingPicksView />);
    case "waiting_pool":
      if (kind === "solo") return withSummary(<WaitingPicksView />);
      return withSummary(
        <WaitingPoolView code={code} full={full} group={kind === "group"} progress={state.progress} area={state.area} />,
      );
    case "swipe": {
      const startIndex = state.cards.length - state.remaining.length;
      if (state.pool) {
        const refs = await getPoolCards(state.session.id, state.remaining);
        // Current and next card get fresh details now; the client fetches the rest as the deck advances.
        const initial = await loadPlaceViews({ code, sessionId: state.session.id, cards: refs.slice(0, 2), photo: "card" });
        return (
          <SwipeView
            code={code}
            cards={refs.map(placeDeckActivity)}
            total={state.cards.length}
            startIndex={startIndex}
            round={state.round}
            places={{ bases: refs.map(placeCardBase), initial }}
            progress={state.progress ?? undefined}
          />
        );
      }
      const cards = await getDeckActivities(state.remaining);
      return <SwipeView code={code} cards={cards} total={state.cards.length} startIndex={startIndex} round={state.round} progress={state.progress ?? undefined} />;
    }
    case "waiting":
      return withSummary(<WaitingView code={code} full={full} group={kind === "group"} progress={state.progress} />);
    case "results": {
      // Only the overlap comes back from loadSessionView; per-person likes never leave it.
      const { matches, nearMisses } = state.results ?? { matches: [], nearMisses: [] };
      // The raw stored area text, not state.area: it pre-fills even after a pool fallback.
      const prefill = prefillFrom({
        setup: state.session.setup,
        areaText: state.session.areaText,
        groupSize: state.session.groupSize,
      });
      if (state.pool) {
        const sid = state.session.id;
        const [mRefs, nRefs] = await Promise.all([getPoolCards(sid, matches), getPoolCards(sid, nearMisses)]);
        const setup = state.session.setup;
        const fetchedAt = new Date();
        const [mLoaded, nViews] = await Promise.all([
          loadPlaceDetailsViews({ code, sessionId: sid, cards: mRefs, photo: "row", hours: wantsHours(setup, mRefs.length) }),
          loadPlaceViews({ code, sessionId: sid, cards: nRefs, photo: "none" }),
        ]);
        const plan = resultsPlan({
          setup,
          fetchedAt,
          matches: mRefs.map((r, i) => ({ id: r.id, role: roleForKind(r.kind), place: true, hours: mLoaded[i].hours })),
        });
        return (
          <ResultsView
            code={code}
            kind={kind}
            matches={[]}
            nearMisses={[]}
            places={{ matches: mLoaded.map((x) => x.view), nearMisses: nViews }}
            nudge={state.finishedLast}
            area={state.area}
            prefill={prefill}
            summary={summary}
            plan={plan}
          />
        );
      }
      const [matchCards, nearMissCards] = await Promise.all([
        getActivitiesInCatalogueOrder(matches),
        getActivitiesInCatalogueOrder(nearMisses),
      ]);
      const plan = resultsPlan({
        setup: state.session.setup,
        fetchedAt: new Date(),
        matches: matchCards.map((a) => ({ id: a.id, role: roleForSlug(a.slug), place: false, hours: null })),
      });
      return (
        <ResultsView
          code={code}
          kind={kind}
          matches={matchCards}
          nearMisses={nearMissCards}
          places={null}
          nudge={state.finishedLast}
          area={state.area}
          prefill={prefill}
          summary={summary}
          plan={plan}
        />
      );
    }
  }
}
}
