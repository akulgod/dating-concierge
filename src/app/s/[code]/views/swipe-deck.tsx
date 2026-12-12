"use client";

import { useRouter } from "next/navigation";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addMatch,
  currentMatch,
  deckSettled,
  dismissMatch,
  EMPTY_MATCH_QUEUE,
  type AfterPopups,
  type MatchQueue,
} from "@/lib/core/match-queue";
import { swipeForKey } from "@/lib/core/deck-keys";
import type { DeckActivity } from "@/lib/db/swipes";
import { saveWithRetry } from "@/lib/flows/save-swipe";
import { recordSwipe } from "../actions";
import { ActionButton } from "./action-button";
import type { Progress } from "@/lib/core/session-state";
import { ActivityCard } from "./activity-card";
import { GroupProgress } from "./group-progress";
import { MatchPopup } from "./match-popup";
import { PlaceCard } from "./place-card";
import { SecondaryButton } from "./ui";
import { usePlaceViews, type PlaceDeck } from "./use-place-views";

const THRESHOLD_PX = 100;
const FLICK_PX_PER_MS = 0.5;
// Matches the dur-fly token; the timeout below needs it as a number.
const FLY_MS = 260;
const BACKOFF_MS = [500, 1000, 2000];

type Pending = { activityId: string; liked: boolean };
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Module-level so its identity is stable across renders (a photo must not reload on every drag move).
function CardFace({
  card,
  places,
  pv,
  interactive,
}: {
  card: DeckActivity;
  places?: PlaceDeck;
  pv: ReturnType<typeof usePlaceViews>;
  interactive: boolean;
}) {
  const base = places?.bases.find((b) => b.id === card.id);
  return base ? (
    <PlaceCard
      base={base}
      view={pv.viewOf(card.id)}
      onRetry={interactive ? () => pv.retry(card.id) : undefined}
      retrying={pv.isLoading(card.id)}
    />
  ) : (
    <ActivityCard activity={card} />
  );
}

export function SwipeDeck({
  code,
  cards,
  total,
  startIndex,
  places,
  initialProgress,
}: {
  code: string;
  cards: DeckActivity[];
  total: number;
  startIndex: number;
  places?: PlaceDeck;
  initialProgress?: Progress;
}) {
  const router = useRouter();
  const [progress, setProgress] = useState(initialProgress);
  const [index, setIndex] = useState(0); // into `cards`
  const cardIds = useMemo(() => cards.map((c) => c.id), [cards]);
  const pv = usePlaceViews(code, places, cardIds, index);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [flying, setFlying] = useState<"left" | "right" | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [done, setDone] = useState(false);
  const [popupId, setPopupId] = useState<string | null>(null);

  // Sequential save queue: one recordSwipe at a time, in order, so the last call is the one that finishes.
  // The reply may carry `match`: pop-ups are queued in matchQ in deck order, and a
  // pending finish or refresh waits until the last one closes.
  const queue = useRef<Pending[]>([]);
  const running = useRef(false);
  const lastFinished = useRef(false);
  const unmounted = useRef(false);
  const drag = useRef<{ startX: number; startT: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Refs, not state, guard commit(): two key presses or taps can land before a
  // re-render, and must not record one card twice and skip the next.
  const indexRef = useRef(0);
  const busy = useRef(false);
  const matchQ = useRef<MatchQueue>(EMPTY_MATCH_QUEUE);
  const likeRef = useRef<HTMLButtonElement>(null);
  const hadPopup = useRef(false);
  // A ref read, so a key press landing before the pop-up renders is still blocked.
  const popupOpen = useCallback(() => currentMatch(matchQ.current) !== null, []);

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
      clearTimeout(timer.current);
    };
  }, []);

  const runAfter = useCallback(
    (next: AfterPopups) => {
      if (next === "done") {
        setDone(true);
        router.refresh();
      } else if (next === "refresh") {
        router.refresh();
      }
    },
    [router],
  );

  const drain = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    while (queue.current.length > 0 && !unmounted.current) {
      const item = queue.current[0];
      const result = await saveWithRetry(() => recordSwipe({ code, ...item }), {
        backoffMs: BACKOFF_MS,
        sleep,
        onError: (err) => console.error(err),
      });
      if (!result) {
        running.current = false;
        setSaveFailed(true);
        return;
      }
      queue.current.shift();
      matchQ.current = addMatch(matchQ.current, item.activityId, result);
      const cur = currentMatch(matchQ.current);
      setPopupId(cur);
      if (cur !== null) hadPopup.current = true;
      setSaveFailed(false);
      if (!result.ok) {
        if (result.reason === "not_allowed" || result.reason === "finished") {
          // The server knows which view this person should see now.
          queue.current = [];
          running.current = false;
          router.refresh();
          return;
        }
        console.error("swipe rejected:", result.reason);
      } else {
        lastFinished.current = result.finished;
        if (result.progress) setProgress(result.progress);
      }
    }
    running.current = false;
    if (unmounted.current) return;
    const settle = (next: "done" | "refresh") => {
      const { q, runNow } = deckSettled(matchQ.current, next);
      matchQ.current = q;
      runAfter(runNow);
    };
    if (lastFinished.current) {
      settle("done");
    } else if (indexRef.current >= cards.length) {
      // Out of cards but the server didn't say finished: let it pick the view
      // (remaining cards, or the finishSwiping repair).
      settle("refresh");
    }
  }, [code, router, cards.length, runAfter]);

  const dismiss = useCallback(() => {
    const { q, runNow } = dismissMatch(matchQ.current);
    matchQ.current = q;
    setPopupId(currentMatch(q));
    runAfter(runNow);
  }, [runAfter]);

  // Once the last pop-up closes, focus goes back to the deck's Like button.
  useEffect(() => {
    if (popupId === null && hadPopup.current) {
      hadPopup.current = false;
      likeRef.current?.focus();
    }
  }, [popupId]);

  const retry = useCallback(() => {
    setSaveFailed(false);
    void drain();
  }, [drain]);

  const commit = useCallback(
    (liked: boolean) => {
      const card = cards[indexRef.current];
      if (popupOpen()) return;
      if (!card || busy.current) return;
      busy.current = true;
      indexRef.current += 1;
      queue.current.push({ activityId: card.id, liked });
      void drain();
      const advance = () => {
        setIndex(indexRef.current);
        setFlying(null);
        setDx(0);
        busy.current = false;
      };
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        advance();
      } else {
        setFlying(liked ? "right" : "left");
        timer.current = setTimeout(advance, FLY_MS);
      }
    },
    [cards, drain, popupOpen],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const action = swipeForKey(e, e.target instanceof HTMLElement ? e.target : null);
      if (action) commit(action === "like");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commit]);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (busy.current || popupOpen()) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startX: e.clientX, startT: e.timeStamp };
    setDragging(true);
  }
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    setDx(e.clientX - drag.current.startX);
  }
  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    drag.current = null;
    setDragging(false);
    if (!start) return;
    const delta = e.clientX - start.startX;
    const velocity = delta / Math.max(e.timeStamp - start.startT, 1);
    const flick = Math.abs(velocity) > FLICK_PX_PER_MS && Math.abs(delta) > 30;
    if (Math.abs(delta) > THRESHOLD_PX || flick) commit(delta > 0);
    else setDx(0);
  }

  if (done) {
    return (
      <p role="status" className="text-title text-ink">
        All done! 🎉
      </p>
    );
  }

  const card = cards[index];
  const next = cards[index + 1];
  const offset = flying === "right" ? 600 : flying === "left" ? -600 : dx;
  const overlay = Math.min(Math.abs(dx) / THRESHOLD_PX, 1);
  const grow = flying ? 1 : overlay;
  const found = popupId ? (cards.find((c) => c.id === popupId) ?? null) : null;
  const popupView = found && places ? pv.viewOf(found.id) : null;
  // A loaded place shows its name; otherwise the kind's label.
  const popupCard = found && popupView?.status === "ok" ? { ...found, title: popupView.name } : found;

  return (
    <div className="flex w-full flex-col items-center gap-5">
      {popupCard && (
        <MatchPopup
          key={popupCard.id}
          activity={popupCard}
          isLast={popupCard.id === cards[cards.length - 1]?.id}
          onDismiss={dismiss}
        />
      )}
      {progress && <GroupProgress progress={progress} />}
      <p className="text-caption text-ink-muted">
        {Math.min(startIndex + index + 1, total)} of {total}
      </p>

      <div className="relative h-[min(var(--size-deck),60vh)] w-full">
        {card ? (
          <>
            {next && (
              <div
                key={next.id}
                aria-hidden
                style={{ "--grow": grow } as CSSProperties}
                className={`pointer-events-none absolute inset-0 motion-safe:scale-[calc(0.95+0.05*var(--grow))] motion-safe:opacity-[calc(0.8+0.2*var(--grow))] ${
                  dragging ? "" : "motion-safe:transition-[scale,opacity] motion-safe:duration-(--dur-settle) motion-safe:ease-spring"
                }`}
              >
                <CardFace card={next} places={places} pv={pv} interactive={false} />
              </div>
            )}
            <div
              key={card.id}
              data-testid="swipe-card"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              style={{ touchAction: "none", transform: `translateX(${offset}px) rotate(${offset / 20}deg)` }}
              className={`absolute inset-0 cursor-grab select-none ${
                dragging
                  ? "transition-none motion-safe:scale-102"
                  : flying
                    ? "transition-[transform,scale] duration-(--dur-fly) ease-out"
                    : "transition-[transform,scale] duration-(--dur-settle) ease-spring motion-reduce:duration-[200ms] motion-reduce:ease-out"
              }`}
            >
              <CardFace card={card} places={places} pv={pv} interactive />
              <span
                aria-hidden
                style={{ opacity: dx > 0 ? overlay : 0 }}
                className="pointer-events-none absolute left-4 top-4 -rotate-12 rounded-pill border-3 border-like bg-surface-raised px-4 py-1 text-stamp text-like"
              >
                YES
              </span>
              <span
                aria-hidden
                style={{ opacity: dx < 0 ? overlay : 0 }}
                className="pointer-events-none absolute right-4 top-4 rotate-12 rounded-pill border-3 border-pass bg-surface-raised px-4 py-1 text-stamp text-pass"
              >
                NOPE
              </span>
            </div>
          </>
        ) : (
          <p className="flex h-full items-center justify-center text-body text-ink-muted">Saving…</p>
        )}
      </div>

      <div className="flex items-center gap-10">
        <ActionButton kind="pass" onClick={() => commit(false)} disabled={!card} />
        <ActionButton kind="like" ref={likeRef} onClick={() => commit(true)} disabled={!card} />
      </div>
      <p aria-hidden="true" className="hidden text-caption text-ink-muted desktop:block">← Pass · Like →</p>

      {saveFailed && (
        <div role="alert" className="flex w-full flex-col items-center gap-3">
          <p className="text-body-sm text-danger">Couldn&apos;t save your last swipe</p>
          <SecondaryButton onClick={retry}>Retry</SecondaryButton>
        </div>
      )}
    </div>
  );
}
