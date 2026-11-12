"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SwipeResult } from "@/lib/core/swipe-input";
import type { DeckActivity } from "@/lib/db/swipes";
import { recordSwipe } from "../actions";
import { ActivityCard } from "./activity-card";

const THRESHOLD_PX = 100;
const FLICK_PX_PER_MS = 0.5;
const FLY_MS = 220;
const BACKOFF_MS = [500, 1000, 2000];

type Pending = { activityId: string; liked: boolean };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function SwipeDeck({
  code,
  cards,
  total,
  startIndex,
}: {
  code: string;
  cards: DeckActivity[];
  total: number;
  startIndex: number;
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0); // into `cards`
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [flying, setFlying] = useState<"left" | "right" | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [done, setDone] = useState(false);

  // Sequential save queue: one recordSwipe at a time, in order, so the last call is the one that finishes.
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

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
      clearTimeout(timer.current);
    };
  }, []);

  const drain = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    while (queue.current.length > 0 && !unmounted.current) {
      const item = queue.current[0];
      let result: SwipeResult | null = null;
      for (let attempt = 0; attempt <= BACKOFF_MS.length && !result; attempt++) {
        try {
          result = await recordSwipe({ code, ...item });
        } catch (err) {
          console.error(err);
          if (attempt < BACKOFF_MS.length) await sleep(BACKOFF_MS[attempt]);
        }
      }
      if (!result) {
        running.current = false;
        setSaveFailed(true);
        return;
      }
      queue.current.shift();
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
      }
    }
    running.current = false;
    if (unmounted.current) return;
    if (lastFinished.current) {
      setDone(true);
      router.refresh();
    } else if (indexRef.current >= cards.length) {
      // Out of cards but the server didn't say finished: let it pick the view
      // (remaining cards, or the finishSwiping repair).
      router.refresh();
    }
  }, [code, router, cards.length]);

  const retry = useCallback(() => {
    setSaveFailed(false);
    void drain();
  }, [drain]);

  const commit = useCallback(
    (liked: boolean) => {
      const card = cards[indexRef.current];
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
    [cards, drain],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowRight") commit(true);
      else if (e.key === "ArrowLeft") commit(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commit]);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (busy.current) return;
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
      <p role="status" className="text-2xl font-bold">
        All done! 🎉
      </p>
    );
  }

  const card = cards[index];
  const next = cards[index + 1];
  const offset = flying === "right" ? 600 : flying === "left" ? -600 : dx;
  const overlay = Math.min(Math.abs(dx) / THRESHOLD_PX, 1);

  return (
    <div className="flex w-full flex-col items-center gap-5">
      <p className="text-sm font-medium text-foreground/60">
        {Math.min(startIndex + index + 1, total)} of {total}
      </p>

      <div className="relative h-[min(58vh,480px)] w-full">
        {card ? (
          <>
            {next && (
              <div aria-hidden className="pointer-events-none absolute inset-0 scale-95 opacity-80">
                <ActivityCard activity={next} />
              </div>
            )}
            <div
              key={card.id}
              data-testid="swipe-card"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              style={{
                touchAction: "none",
                transform: `translateX(${offset}px) rotate(${offset / 20}deg)`,
                transition: dragging ? "none" : `transform ${FLY_MS}ms ease-out`,
              }}
              className="absolute inset-0 cursor-grab select-none"
            >
              <ActivityCard activity={card} />
              <span
                aria-hidden
                style={{ opacity: dx > 0 ? overlay : 0 }}
                className="absolute left-4 top-4 -rotate-12 rounded-lg border-4 border-emerald-500 px-2 text-2xl font-extrabold text-emerald-500"
              >
                YES
              </span>
              <span
                aria-hidden
                style={{ opacity: dx < 0 ? overlay : 0 }}
                className="absolute right-4 top-4 rotate-12 rounded-lg border-4 border-rose-500 px-2 text-2xl font-extrabold text-rose-500"
              >
                NOPE
              </span>
            </div>
          </>
        ) : (
          <p className="flex h-full items-center justify-center text-foreground/60">Saving…</p>
        )}
      </div>

      <div className="flex items-center gap-10">
        <button
          type="button"
          aria-label="Pass"
          onClick={() => commit(false)}
          disabled={!card}
          className="size-16 rounded-full border-2 border-rose-400 text-3xl text-rose-500 shadow transition active:scale-90 disabled:opacity-40"
        >
          ✕
        </button>
        <button
          type="button"
          aria-label="Like"
          onClick={() => commit(true)}
          disabled={!card}
          className="size-16 rounded-full border-2 border-emerald-400 text-3xl text-emerald-500 shadow transition active:scale-90 disabled:opacity-40"
        >
          ♥
        </button>
      </div>

      {saveFailed && (
        <div role="alert" className="flex flex-col items-center gap-2 text-sm">
          <p>Couldn&apos;t save your last swipe</p>
          <button type="button" onClick={retry} className="rounded-full border-2 border-foreground/15 px-5 py-2 font-semibold">
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
